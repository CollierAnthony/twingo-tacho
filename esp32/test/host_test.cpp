// Tests sur PC, sans carte ni voiture : un faux calculateur répond sur un faux fil K.
//   g++ -std=c++17 -pthread -Isrc test/host_test.cpp src/domain/*.cpp -o host_test && ./host_test
#include <cstdio>
#include <cstdlib>
#include <deque>
#include <string>

#include "adapters/maintenance_messages.h"
#include "adapters/tachometer_frame.h"
#include "domain/car_engine_source.h"
#include "domain/elapsed_time.h"
#include "domain/engine_monitor.h"
#include "domain/exchange_log.h"
#include "domain/firmware_update.h"
#include "domain/kline_car_link.h"
#include "domain/measure_schedule.h"
#include "domain/reply_outbox.h"
#include "domain/request_pacing.h"
#include "domain/shift_light.h"
#include "domain/shift_settings.h"

static int checks = 0;
#define CHECK(condition)                                               \
  do {                                                                 \
    checks++;                                                          \
    if (!(condition)) {                                                \
      std::printf("ECHEC ligne %d : %s\n", __LINE__, #condition);      \
      std::exit(1);                                                    \
    }                                                                  \
  } while (0)

enum class EcuKind { Fast, Slow, Absent };

// Horloge virtuelle : aucun test n'attend vraiment.
class SimulatedCar : public KLineBus {
 public:
  explicit SimulatedCar(EcuKind kind) : kind(kind) {}

  uint16_t rpm = 850;
  uint8_t coolant = 89 + 40;
  std::vector<uint16_t> faults;
  bool hidesItsList = false;       // ne répond qu'au régime, comme certains vieux calculateurs
  double shortestPauseMs = 55;     // en dessous, il fait la sourde oreille
  double shortestByteGapMs = 5;
  int ignoredRequests = 0;
  bool hasEcho = true;
  bool corruptsReplies = false;
  bool refusesRequests = false;
  double nowMs = 0;
  int wakeUps = 0;
  std::string anomaly;
  std::deque<Bytes> requests;

  void ignitionOff() { kind = EcuKind::Absent; session = false; }
  void ignitionOn(EcuKind newKind) { kind = newKind; }

  void holdLow(uint32_t ms) override {
    if (lowMs == 0) idleBeforeLow = idleMs;
    levels.push_back({false, ms});
    nowMs += ms; lowMs = ms; idleMs = 0;
  }
  void stayIdle(uint32_t ms) override {
    levels.push_back({true, ms});
    nowMs += ms; idleMs += ms;
    if (lowMs == 25 && idleMs == 25) { fastWakeUpSeen = idleBeforeLow >= 300; }
    if (idleMs >= 25) lowMs = 0;
  }
  void send(uint8_t byte) override {
    const double gap = idleMs;
    if (awaitingKeywordReply) {
      awaitingKeywordReply = false;
      if (gap < 25 || gap > 50) anomaly = "réponse au mot-clé hors délai";
      echo(byte);
      if (byte == 0x70) { incoming.push_back({0xCC, 30}); session = true; lastActivity = nowMs; }
      advanceByte();
      return;
    }
    if (request.empty()) { requestGap = gap; isTooFast = false; } else if (gap > 20) { anomaly = "écart entre octets hors norme"; }
    if (!request.empty() && gap < shortestByteGapMs) isTooFast = true;
    echo(byte);
    request.push_back(byte);
    advanceByte();
    if (request.size() == kwp::expectedSize(request[0])) { requests.push_back(request); handle(request); request.clear(); }
  }
  int receive(uint32_t timeoutMs) override {
    checkSlowAddress();
    if (incoming.empty() || incoming.front().delay > timeoutMs) { nowMs += timeoutMs; idleMs += timeoutMs; return NOTHING_RECEIVED; }
    const auto next = incoming.front(); incoming.pop_front();
    nowMs += next.delay; idleMs = 0;
    return next.byte;
  }
  void discardReceived() override { incoming.clear(); request.clear(); }
  uint32_t clock() const { return static_cast<uint32_t>(nowMs); }

 private:
  struct Level { bool high; uint32_t ms; };
  struct Incoming { uint8_t byte; double delay; };

  void advanceByte() { nowMs += 0.96; idleMs = 0; }
  void echo(uint8_t byte) { if (hasEcho) incoming.push_back({byte, 0}); }

  void checkSlowAddress() {
    if (kind != EcuKind::Slow || levels.size() < 9) return;
    unsigned address = 0;
    const size_t start = levels.size() - 9;
    for (size_t i = start; i < levels.size(); i++) if (levels[i].ms != 200) return;
    if (levels[start].high) return;
    for (int bit = 0; bit < 8; bit++) address |= unsigned(levels[start + 1 + bit].high) << bit;
    levels.clear();
    if (address != 0x33) return;
    wakeUps++;
    incoming.push_back({0x55, 200 + 100}); incoming.push_back({0xEF, 5}); incoming.push_back({0x8F, 5});
    awaitingKeywordReply = true;
  }

  void reply(Bytes payload) {
    Bytes frame = {uint8_t(0x80 | payload.size()), 0xF1, 0x11};
    frame.insert(frame.end(), payload.begin(), payload.end());
    uint8_t sum = 0; for (auto b : frame) sum += b;
    frame.push_back(corruptsReplies ? sum + 1 : sum);
    double delay = 30;
    for (auto b : frame) { incoming.push_back({b, delay}); delay = 1.5; }
    lastActivity = nowMs + 45;
  }

  void handle(const Bytes& frame) {
    if (kind == EcuKind::Absent || !hasEcho) return;
    if (session && nowMs - lastActivity > 5000) session = false;
    const Bytes start = {0xC1, 0x33, 0xF1, 0x81, 0x66};
    if (frame == start) {
      if (kind != EcuKind::Fast || !fastWakeUpSeen) return;
      fastWakeUpSeen = false; session = true; wakeUps++;
      return reply({0xC1, 0x8F, 0xEF});
    }
    if (!session) return;
    if (isTooFast || requestGap < shortestPauseMs) { ignoredRequests++; return; }
    if (refusesRequests) return reply({0x7F, 0x01, 0x12});
    const Bytes question(frame.begin() + 3, frame.end() - 1);
    answer(question);
  }

  // Une Twingo : peu de mesures, et la liste qui va avec.
  void answer(const Bytes& question) {
    if (question == Bytes{0x03}) {
      size_t sent = 0;
      do {
        Bytes group = {0x43};
        for (size_t i = 0; i < 3; i++, sent++) {
          const uint16_t fault = sent < faults.size() ? faults[sent] : 0;
          group.push_back(fault >> 8); group.push_back(fault & 0xFF);
        }
        reply(group);
      } while (sent < faults.size());
      return;
    }
    if (question[0] == 0x02) {
      if (!faults.empty() && question[1] == 0x0C) reply({0x42, 0x0C, 0x00, 0x23, 0xA0});
      return;
    }
    if (question[0] != 0x01) { anomaly = "question interdite"; return; }
    const unsigned quarters = rpm * 4u;
    switch (question[1]) {
      case 0x0C: return reply({0x41, 0x0C, uint8_t(quarters >> 8), uint8_t(quarters)});
      case 0x00: if (!hidesItsList) reply({0x41, 0x00, 0x98, 0x1A, 0x00, 0x00}); return;  // 01 04 05 0C 0D 0F
      case 0x01: return reply({0x41, 0x01, uint8_t(faults.size()), 0, 0, 0});
      case 0x04: return reply({0x41, 0x04, 0x80});
      case 0x05: return reply({0x41, 0x05, coolant});
      case 0x0D: return reply({0x41, 0x0D, 80});
      case 0x0F: return reply({0x41, 0x0F, 61});
      default: anomaly = "mesure absente de la liste";
    }
  }

  EcuKind kind;
  std::deque<Level> levels;
  std::deque<Incoming> incoming;
  Bytes request;
  bool session = false, fastWakeUpSeen = false, awaitingKeywordReply = false, isTooFast = false;
  double idleMs = 0, lowMs = 0, idleBeforeLow = 0, requestGap = 0, lastActivity = 0;
};

static void framesMatchTheStandard() {
  CHECK((kwp::buildRequest({0x81}) == Bytes{0xC1, 0x33, 0xF1, 0x81, 0x66}));
  CHECK((kwp::buildRequest({0x01, 0x0C}) == Bytes{0xC2, 0x33, 0xF1, 0x01, 0x0C, 0xF3}));
  CHECK((kwp::extractPayload({0x83, 0xF1, 0x11, 0xC1, 0x8F, 0xEF, 0xC4}) == Bytes{0xC1, 0x8F, 0xEF}));
  CHECK(kwp::extractPayload({0x83, 0xF1, 0x11, 0xC1, 0x8F, 0xEF, 0xC5}).empty());
  CHECK(kwp::extractPayload({0x83, 0xF1}).empty());
  CHECK(kwp::extractPayload({}).empty());
}

const Bytes ASK_RPM = {0x01, 0x0C};

static CarAnswer askRpm(KLineCarLink& link) { return link.ask(ASK_RPM); }

static void readsRpm(EcuKind kind) {
  SimulatedCar car(kind);
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CarEngineSource engine(link);
  for (const uint16_t rpm : {0, 850, 1726, 3000, 5500, 6000}) {
    car.rpm = rpm;
    EngineReading reading;
    do { reading = engine.read(car.clock()); } while (!reading.rpm);
    CHECK(reading.status == EngineStatus::Ok);
    CHECK(reading.rpm == rpm);
  }
  CHECK(car.wakeUps == 1);
  CHECK(car.anomaly.empty());
}

static void reportsAnAbsentEcu() {
  SimulatedCar car(EcuKind::Absent);
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CHECK(askRpm(link).status == LinkStatus::Unreachable);
  CHECK(car.nowMs < 20000);
  std::printf("  calculateur muet : réponse en %.1f s\n", car.nowMs / 1000);
}

static void reportsBadWiring() {
  SimulatedCar car(EcuKind::Fast);
  car.hasEcho = false;
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CHECK(askRpm(link).status == LinkStatus::Unreachable);
}

static void ignoresDamagedOrRefusedReplies() {
  SimulatedCar car(EcuKind::Fast);
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CarEngineSource engine(link);
  CHECK(engine.read(0).status == EngineStatus::Ok);
  car.corruptsReplies = true;
  CHECK(engine.read(0).status == EngineStatus::NoReply);
  car.corruptsReplies = false;
  CHECK(engine.read(0).status == EngineStatus::Ok);
  car.refusesRequests = true;
  const EngineReading refused = engine.read(0);
  CHECK(refused.status == EngineStatus::NoReply && refused.replies.empty());
}

static void recoversAfterIgnitionOff(EcuKind kind) {
  SimulatedCar car(kind);
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CHECK(askRpm(link).status == LinkStatus::Ok);
  car.ignitionOff();
  for (int i = 0; i < 3; i++) CHECK(askRpm(link).status == LinkStatus::NoReply);
  CHECK(askRpm(link).status == LinkStatus::Unreachable);
  car.ignitionOn(kind);
  const double before = car.nowMs;
  CHECK(askRpm(link).status == LinkStatus::Ok);
  std::printf("  reprise après coupure du contact : %.2f s\n", (car.nowMs - before) / 1000);
  CHECK(car.nowMs - before < 3000);
  CHECK(car.anomaly.empty());
}

static double readingsPerSecond(SimulatedCar& car, CarEngineSource& engine, int count) {
  const double before = car.nowMs;
  for (int i = 0; i < count; i++) engine.read(car.clock());
  return count / ((car.nowMs - before) / 1000);
}

static void speedsUpOnlyIfTheCarFollows() {
  SimulatedCar patient(EcuKind::Fast);
  patient.shortestPauseMs = 10;
  patient.shortestByteGapMs = 0;
  KLineCarLink patientLink(patient, KLineCarLink::WakeUp::Slow);
  CarEngineSource patientEngine(patientLink);
  readingsPerSecond(patient, patientEngine, 200);
  const double fast = readingsPerSecond(patient, patientEngine, 200);
  CHECK(patient.ignoredRequests == 0);
  CHECK(fast > 13);

  SimulatedCar strict(EcuKind::Fast);
  KLineCarLink strictLink(strict, KLineCarLink::WakeUp::Slow);
  CarEngineSource strictEngine(strictLink);
  readingsPerSecond(strict, strictEngine, 200);
  const double normal = readingsPerSecond(strict, strictEngine, 200);
  CHECK(strict.ignoredRequests == 1);  // un seul essai raté, puis plus jamais
  CHECK(strict.wakeUps == 1);          // et le dialogue n'est pas perdu
  CHECK(normal > 7);
  std::printf("  cadence simulée : %.1f lectures par seconde, %.1f si la voiture suit\n", normal, fast);
}

static void triesTheOtherWakeUp() {
  for (const auto preferred : {KLineCarLink::WakeUp::Fast, KLineCarLink::WakeUp::Slow}) {
    for (const auto kind : {EcuKind::Fast, EcuKind::Slow}) {
      SimulatedCar car(kind);
      KLineCarLink link(car, preferred);
      CHECK(askRpm(link).status == LinkStatus::Ok);
      if (kind == EcuKind::Slow && preferred == KLineCarLink::WakeUp::Slow) {
        std::printf("  première lecture sur la Twingo : %.1f s\n", car.nowMs / 1000);
      }
    }
  }
}

static size_t countRepliesTo(const std::vector<Bytes>& replies, uint8_t service, uint8_t pid) {
  size_t count = 0;
  for (const Bytes& reply : replies) count += reply.size() > 1 && reply[0] == service && reply[1] == pid;
  return count;
}

static std::vector<Bytes> repliesDuring(SimulatedCar& car, CarEngineSource& engine, double durationMs) {
  std::vector<Bytes> replies;
  const double end = car.nowMs + durationMs;
  while (car.nowMs < end) {
    for (const Bytes& reply : engine.read(car.clock()).replies) replies.push_back(reply);
  }
  return replies;
}

static void readsOnlyWhatTheCarKnows() {
  SimulatedCar car(EcuKind::Slow);
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CarEngineSource engine(link);
  const auto replies = repliesDuring(car, engine, 30000);
  CHECK(car.anomaly.empty());  // rien demandé hors de la liste
  const size_t rpms = countRepliesTo(replies, 0x41, 0x0C);
  const size_t speeds = countRepliesTo(replies, 0x41, 0x0D);
  const size_t coolants = countRepliesTo(replies, 0x41, 0x05);
  CHECK(rpms > replies.size() * 6 / 10);
  CHECK(speeds > 25);
  CHECK(coolants >= 4 && coolants <= 8);
  CHECK(countRepliesTo(replies, 0x41, 0x0B) == 0);
  CHECK(countRepliesTo(replies, 0x42, 0x0C) == 0);  // pas de défaut, pas de conditions à relire
}

static void favorsTheRpmNearTheShift() {
  SimulatedCar car(EcuKind::Fast);
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CarEngineSource engine(link);
  engine.watchRpmCloselyFrom(3650);
  repliesDuring(car, engine, 10000);
  car.rpm = 4500;
  const auto replies = repliesDuring(car, engine, 20000);
  CHECK(countRepliesTo(replies, 0x41, 0x0C) > replies.size() * 8 / 10);
  CHECK(countRepliesTo(replies, 0x41, 0x0D) > 5);
}

static void getsByWithACarThatHidesItsList() {
  SimulatedCar car(EcuKind::Fast);
  car.hidesItsList = true;
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CarEngineSource engine(link);
  const auto replies = repliesDuring(car, engine, 60000);
  CHECK(countRepliesTo(replies, 0x41, 0x0C) == replies.size());
  CHECK(replies.size() > 300);
  CHECK(car.wakeUps == 1);
  CHECK(car.anomaly.empty());
}

static void readsEveryFault() {
  SimulatedCar car(EcuKind::Fast);
  car.faults = {0x0130, 0x0301, 0x0505, 0x1234};
  KLineCarLink link(car, KLineCarLink::WakeUp::Slow);
  CarEngineSource engine(link);
  const auto replies = repliesDuring(car, engine, 20000);
  size_t groups = 0;
  for (const Bytes& reply : replies) groups += reply[0] == 0x43;
  CHECK(groups == 2);  // quatre défauts : deux réponses de trois
  CHECK(countRepliesTo(replies, 0x42, 0x0C) == 1);
  CHECK(car.wakeUps == 1);
  CHECK(car.anomaly.empty());
}

static void outboxKeepsTheLatest() {
  ReplyOutbox outbox;
  CHECK(!outbox.take());
  for (uint32_t i = 0; i < ReplyOutbox::CAPACITY + 2; i++) outbox.put({i, {0x41}});
  CHECK(outbox.take()->atMs == 2);
  CHECK(outbox.take()->atMs == 3);
}

static void logKeepsTheWakeUpAndTheLatest() {
  ExchangeLog log;
  log.startWakeUp(200);
  log.startLine();
  log.received(0x55);
  log.startLine();
  log.startLine();
  log.sent(0x70);
  log.nothingReceived();
  CHECK(log.wakeUpExchanges() == "reveil 200 ms\n <55\n >70 (rien)");
  CHECK(log.latestExchanges().empty());
  for (int i = 0; i < 5000; i++) log.sent(0x11);
  log.received(0x22);
  CHECK(log.wakeUpExchanges().rfind("reveil 200 ms\n <55", 0) == 0);
  CHECK(log.latestExchanges().substr(log.latestExchanges().size() - 4) == " <22");
  CHECK(log.wakeUpExchanges().size() <= 512);  // limite d'une lecture Bluetooth
  CHECK(log.latestExchanges().size() <= 512);
}

static void framesForThePhone() {
  CHECK((encodeTachometerFrame(1726, 3) == TachometerFrame{1, 0xBE, 0x06, 3}));
  CHECK((encodeTachometerFrame(0, 0) == TachometerFrame{1, 0, 0, 0}));
  CHECK((encodeTachometerFrame(std::nullopt, 0) == TachometerFrame{0, 0, 0, 0}));
  // Mêmes octets que dans tachometerFrame.spec.ts, côté appli.
  const TimedReply speed{0x12345, {0x41, 0x0D, 0x50}};
  CHECK((encodeTachometerFrame(1726, 3, speed) == TachometerFrame{1, 0xBE, 0x06, 3, 0x45, 0x23, 0x41, 0x0D, 0x50}));
  const TimedReply tooLong{0, Bytes(40, 0x43)};
  CHECK(encodeTachometerFrame(850, 0, tooLong).size() == MAX_TACHOMETER_FRAME_SIZE);
}

static size_t countLit(const Lamps& lamps) {
  size_t count = 0;
  for (const bool lamp : lamps) count += lamp;
  return count;
}

static void shiftLightFollowsTheRpm() {
  ShiftLight light({4000, 4400, 4700, 5000, 5250, 5500});
  CHECK(countLit(light.update(850, 0)) == 0);
  CHECK(countLit(light.update(3999, 0)) == 0);
  CHECK(countLit(light.update(4000, 0)) == 1);
  CHECK(countLit(light.update(5300, 0)) == 5);
  CHECK(countLit(light.update(5160, 0)) == 5);  // marge de 100 tr/min
  CHECK(countLit(light.update(5140, 0)) == 4);
  CHECK(countLit(light.update(5500, 0)) == 6);
  CHECK(countLit(light.update(5500, 100)) == 0);  // clignote
  CHECK(countLit(light.update(5450, 200)) == 6);
  CHECK(countLit(light.update(5390, 100)) == 5);
  CHECK(countLit(light.update(850, 0)) == 0);
  light.update(5500, 100);
  CHECK(light.litLamps() == 6);  // le téléphone gère son propre clignotement
  const Lamps searching = light.update(std::nullopt, 0);
  CHECK(light.litLamps() == 0);
  CHECK(searching[0] && countLit(searching) == 1);
  CHECK(countLit(light.update(std::nullopt, 500)) == 0);
}

static EngineReading rpmReading(uint16_t rpm) { return {EngineStatus::Ok, rpm, std::nullopt, {}}; }
static EngineReading coolantReading(int celsius) { return {EngineStatus::Ok, std::nullopt, celsius, {}}; }
static EngineReading failure(EngineStatus status) { return {status, std::nullopt, std::nullopt, {}}; }

static void monitorForgetsOldValues() {
  EngineMonitor monitor;
  CHECK(!monitor.currentRpm(0));
  monitor.record(rpmReading(3000), 1000);
  CHECK(monitor.currentRpm(1500) == 3000);
  CHECK(monitor.currentRpm(999) == 3000);
  monitor.record(failure(EngineStatus::NoReply), 1600);
  monitor.record(coolantReading(89), 1700);
  CHECK(monitor.currentRpm(1900) == 3000);  // un raté isolé ne fait pas clignoter
  CHECK(!monitor.currentRpm(2001));
  monitor.record(rpmReading(3100), 2100);
  monitor.record(failure(EngineStatus::Unreachable), 2200);
  CHECK(!monitor.currentRpm(2201));
}

static void monitorKnowsAColdEngine() {
  EngineMonitor monitor;
  CHECK(!monitor.isCold());  // inconnue : on ne bride personne
  monitor.record(coolantReading(20), 0);
  CHECK(monitor.isCold());
  monitor.record(coolantReading(59), 0);
  CHECK(monitor.isCold());
  monitor.record(coolantReading(60), 0);
  CHECK(!monitor.isCold());
  monitor.record(coolantReading(57), 0);
  CHECK(!monitor.isCold());  // pas d'hésitation autour de 60
  monitor.record(coolantReading(30), 0);
  monitor.record(failure(EngineStatus::Unreachable), 0);
  CHECK(!monitor.isCold());
}

// Retient ce qui est écrit, sans mémoire d'ESP32.
class FakeStorage : public FirmwareStorage {
 public:
  static constexpr uint32_t CAPACITY = 1000;
  Bytes written;
  uint32_t expected = 0;
  bool isOpen = false;
  bool isActivated = false;
  bool breaksDown = false;
  bool findsItDamaged = false;

  bool begin(uint32_t size) override {
    written.clear();
    expected = size;
    isOpen = size > 0 && size <= CAPACITY;
    return isOpen;
  }
  bool write(const uint8_t* data, size_t length) override {
    if (breaksDown) return false;
    written.insert(written.end(), data, data + length);
    return true;
  }
  bool finish() override {
    isActivated = !findsItDamaged && written.size() == expected;
    return isActivated;
  }
  void discard() override { isOpen = false; }
};

constexpr uint16_t MY_PHONE = 0;
constexpr uint16_t STRANGER = 1;
const Bytes HALF(50, 0xAB);

static bool isAt(const FirmwareUpdate& update, UpdatePhase phase, UpdateFailure failure = UpdateFailure::None) {
  return update.status().phase == phase && update.status().failure == failure;
}

static void installsACompleteProgram() {
  FakeStorage storage;
  FirmwareUpdate update(storage);
  update.request(MY_PHONE, 100, 0);
  CHECK(isAt(update, UpdatePhase::WaitingForButton));
  CHECK(!update.isWriting());
  update.pressButton(1000);
  CHECK(update.isWriting());
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 1100);
  CHECK(isAt(update, UpdatePhase::Receiving));
  CHECK(!storage.isActivated);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 1200);
  CHECK(isAt(update, UpdatePhase::Installed));
  CHECK(storage.isActivated);
  update.request(STRANGER, 100, 1300);
  CHECK(isAt(update, UpdatePhase::Installed));
}

static void nothingIsWrittenWithoutTheButton() {
  FakeStorage storage;
  FirmwareUpdate update(storage);
  update.pressButton(0);  // un appui avant la demande ne compte pas
  update.request(MY_PHONE, 100, 10);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 20);
  CHECK(storage.written.empty());
  update.watchDeadlines(10 + FirmwareUpdate::BUTTON_TIMEOUT_MS);
  CHECK(isAt(update, UpdatePhase::WaitingForButton));
  update.watchDeadlines(11 + FirmwareUpdate::BUTTON_TIMEOUT_MS);
  CHECK(isAt(update, UpdatePhase::Failed, UpdateFailure::ButtonNotPressed));
  CHECK(!storage.isOpen);
  update.pressButton(50000);  // trop tard
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 50001);
  CHECK(storage.written.empty());
}

static void aStrangerCannotInterfere() {
  FakeStorage storage;
  FirmwareUpdate update(storage);
  update.request(MY_PHONE, 100, 0);
  update.request(STRANGER, 50, 1);  // ne profite pas de mon appui
  update.cancel(STRANGER);
  update.pressButton(2);
  update.receive(STRANGER, HALF.data(), HALF.size(), 3);
  CHECK(storage.expected == 100);
  CHECK(storage.written.empty());
  CHECK(isAt(update, UpdatePhase::Receiving));
}

static void refusesBadPrograms() {
  FakeStorage storage;
  FirmwareUpdate update(storage);
  update.request(MY_PHONE, FakeStorage::CAPACITY + 1, 0);
  CHECK(isAt(update, UpdatePhase::Failed, UpdateFailure::TooLarge));
  const uint32_t revision = update.status().revision;
  update.request(MY_PHONE, FakeStorage::CAPACITY + 1, 1);
  CHECK(update.status().revision != revision);  // le deuxième refus aussi est annoncé

  storage.findsItDamaged = true;
  update.request(MY_PHONE, 50, 2);
  update.pressButton(3);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 4);
  CHECK(isAt(update, UpdatePhase::Failed, UpdateFailure::InvalidProgram));

  storage.findsItDamaged = false;
  update.request(MY_PHONE, 49, 5);
  update.pressButton(6);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 7);  // plus long qu'annoncé
  CHECK(isAt(update, UpdatePhase::Failed, UpdateFailure::InvalidProgram));
  CHECK(!storage.isActivated);

  storage.breaksDown = true;
  update.request(MY_PHONE, 100, 8);
  update.pressButton(9);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 10);
  CHECK(isAt(update, UpdatePhase::Failed, UpdateFailure::WriteFailed));
}

static void survivesAnInterruption() {
  FakeStorage storage;
  FirmwareUpdate update(storage);
  update.request(MY_PHONE, 100, 0);
  update.pressButton(0);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 10);
  update.watchDeadlines(11 + FirmwareUpdate::SILENCE_TIMEOUT_MS);
  CHECK(isAt(update, UpdatePhase::Failed, UpdateFailure::TransferInterrupted));
  CHECK(!update.isWriting());  // la lecture du moteur reprend

  update.request(MY_PHONE, 50, 20000);  // et on peut recommencer de zéro
  update.pressButton(20001);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 20002);
  CHECK(isAt(update, UpdatePhase::Installed));
  CHECK(storage.written.size() == 50);
}

// Le Bluetooth note l'heure d'un morceau pendant que la boucle principale tient encore
// la sienne, un peu plus ancienne.
static void toleratesAnEventNewerThanTheClockReading() {
  FakeStorage storage;
  FirmwareUpdate update(storage);
  update.request(MY_PHONE, 100, 1001);
  update.watchDeadlines(1000);
  CHECK(isAt(update, UpdatePhase::WaitingForButton));
  update.pressButton(1010);
  update.receive(MY_PHONE, HALF.data(), HALF.size(), 1021);
  update.watchDeadlines(1020);
  CHECK(isAt(update, UpdatePhase::Receiving));

  constexpr uint32_t JUST_BEFORE_RESET = 0xFFFFFFF0;  // le compteur repart de 0 après 49 jours
  CHECK(elapsedMs(JUST_BEFORE_RESET, 4) == 20);
  CHECK(elapsedMs(4, JUST_BEFORE_RESET) == 0);
}

static void canBeCancelled() {
  FakeStorage storage;
  FirmwareUpdate update(storage);
  update.request(MY_PHONE, 100, 0);
  update.pressButton(1);
  update.cancel(MY_PHONE);
  CHECK(isAt(update, UpdatePhase::Idle));
  CHECK(!storage.isOpen);
}

static void shiftSettingsChangeTheThresholds() {
  const ShiftSettings road;
  const ShiftSettings standstillTest{ShiftProfile::StandstillTest, true, road.shiftRpm};
  ShiftLight light(thresholdsFor(road));
  CHECK(countLit(light.update(3200, 0)) == 0);
  light.use(thresholdsFor(standstillTest));
  CHECK(countLit(light.update(3200, 0)) == 6);
  light.use(thresholdsFor(road));
  CHECK(countLit(light.update(3200, 0)) == 0);
}

static void theOtherLampsFollowTheShiftRpm() {
  const ShiftSettings revvyEngine{ShiftProfile::Road, true, 7000};
  ShiftLight light(thresholdsFor(revvyEngine));
  CHECK(countLit(light.update(5000, 0)) == 0);
  CHECK(countLit(light.update(6990, 0)) == 5);
  CHECK(countLit(light.update(7000, 0)) == 6);

  // Des seuils trop proches se confondraient : un voyant ne s'éteint que 100 tr/min sous le sien.
  for (const uint16_t rpm : {MIN_SHIFT_RPM, DEFAULT_SHIFT_RPM, MAX_SHIFT_RPM}) {
    const ShiftThresholds thresholds = thresholdsFor({ShiftProfile::Road, true, rpm});
    for (size_t i = 1; i < LAMP_COUNT; i++) CHECK(thresholds[i] > thresholds[i - 1] + 100);
  }
}

static void aColdEngineShiftsEarlier() {
  const ShiftSettings road;
  CHECK(thresholdsFor(road, false).back() == DEFAULT_SHIFT_RPM);
  CHECK(thresholdsFor(road, true).back() == COLD_SHIFT_RPM);
  CHECK(thresholdsFor({ShiftProfile::Road, false, 5000}, true).back() == 5000);
  CHECK(thresholdsFor({ShiftProfile::Road, true, 3200}, true).back() == 3200);  // jamais plus tard
  CHECK(thresholdsFor({ShiftProfile::StandstillTest, true, 5000}, true).back() == 3200);
}

static void maintenanceMessages() {
  const uint8_t request[] = {0x01, 0x50, 0x48, 0x11, 0x00};
  const auto command = decodeMaintenanceCommand(request, sizeof(request));
  CHECK(command && command->kind == MaintenanceCommand::Kind::RequestUpdate && command->programSize == 1132624);
  const uint8_t cancel[] = {0x02};
  CHECK(decodeMaintenanceCommand(cancel, 1)->kind == MaintenanceCommand::Kind::CancelUpdate);
  CHECK(!decodeMaintenanceCommand(request, 4));
  CHECK(!decodeMaintenanceCommand(request, 0));
  const uint8_t standstill[] = {0x03, 0x01};
  const auto choice = decodeMaintenanceCommand(standstill, 2);
  CHECK(choice && choice->kind == MaintenanceCommand::Kind::ChooseShiftProfile);
  CHECK(choice->shiftProfile == ShiftProfile::StandstillTest);
  const uint8_t unknownProfile[] = {0x03, 0x02};
  CHECK(!decodeMaintenanceCommand(unknownProfile, 2));
  const uint8_t rpm7000[] = {0x04, 0x58, 0x1B};
  const auto rpmChoice = decodeMaintenanceCommand(rpm7000, 3);
  CHECK(rpmChoice && rpmChoice->kind == MaintenanceCommand::Kind::ChooseShiftRpm && rpmChoice->shiftRpm == 7000);
  const uint8_t tooLow[] = {0x04, 0xB7, 0x0B};
  const uint8_t tooHigh[] = {0x04, 0x29, 0x23};
  CHECK(!decodeMaintenanceCommand(tooLow, 3));
  CHECK(!decodeMaintenanceCommand(tooHigh, 3));
  CHECK(!decodeMaintenanceCommand(rpm7000, 2));
  const uint8_t unprotect[] = {0x05, 0x00};
  const auto coldChoice = decodeMaintenanceCommand(unprotect, 2);
  CHECK(coldChoice && coldChoice->kind == MaintenanceCommand::Kind::ChooseColdProtection && !coldChoice->protectsColdEngine);
  const uint8_t nonsense[] = {0x05, 0x02};
  CHECK(!decodeMaintenanceCommand(nonsense, 2));
  CHECK(describeDevice("voiture", "v3", {ShiftProfile::StandstillTest, true, 7000}) == "voiture\nv3\n1\n7000\n1");
  CHECK((encodeUpdateStatus({UpdatePhase::Failed, UpdateFailure::InvalidProgram}) == std::array<uint8_t, 2>{4, 5}));
}

int main() {
  framesMatchTheStandard();
  readsRpm(EcuKind::Fast);
  readsRpm(EcuKind::Slow);
  reportsAnAbsentEcu();
  reportsBadWiring();
  ignoresDamagedOrRefusedReplies();
  recoversAfterIgnitionOff(EcuKind::Fast);
  recoversAfterIgnitionOff(EcuKind::Slow);
  speedsUpOnlyIfTheCarFollows();
  triesTheOtherWakeUp();
  readsOnlyWhatTheCarKnows();
  favorsTheRpmNearTheShift();
  getsByWithACarThatHidesItsList();
  readsEveryFault();
  outboxKeepsTheLatest();
  logKeepsTheWakeUpAndTheLatest();
  framesForThePhone();
  shiftLightFollowsTheRpm();
  monitorForgetsOldValues();
  monitorKnowsAColdEngine();
  installsACompleteProgram();
  nothingIsWrittenWithoutTheButton();
  aStrangerCannotInterfere();
  refusesBadPrograms();
  survivesAnInterruption();
  toleratesAnEventNewerThanTheClockReading();
  canBeCancelled();
  shiftSettingsChangeTheThresholds();
  theOtherLampsFollowTheShiftRpm();
  aColdEngineShiftsEarlier();
  maintenanceMessages();
  std::printf("%d vérifications, tout est bon\n", checks);
}
