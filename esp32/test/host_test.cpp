// Tests sur PC, sans carte ni voiture : un faux calculateur répond sur un faux fil K.
//   g++ -std=c++17 -pthread -Isrc test/host_test.cpp src/domain/*.cpp -o host_test && ./host_test
#include <cstdio>
#include <cstdlib>
#include <deque>
#include <string>

#include "adapters/maintenance_messages.h"
#include "adapters/tachometer_frame.h"
#include "domain/elapsed_time.h"
#include "domain/exchange_log.h"
#include "domain/firmware_update.h"
#include "domain/kline_rpm_source.h"
#include "domain/rpm_monitor.h"
#include "domain/shift_light.h"
#include "domain/shift_settings.h"
#include "domain/standby.h"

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
    if (request.empty()) { requestGap = gap; } else if (gap < 5 || gap > 20) { anomaly = "écart entre octets hors norme"; }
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
    const Bytes askRpm = {0xC2, 0x33, 0xF1, 0x01, 0x0C, 0xF3};
    if (frame == start) {
      if (kind != EcuKind::Fast || !fastWakeUpSeen) return;
      fastWakeUpSeen = false; session = true; wakeUps++;
      return reply({0xC1, 0x8F, 0xEF});
    }
    if (frame != askRpm) { anomaly = "message inattendu envoyé à la voiture"; return; }
    if (!session) return;
    if (requestGap < 55) anomaly = "demande trop tôt après la réponse";
    if (refusesRequests) return reply({0x7F, 0x01, 0x12});
    const unsigned quarters = rpm * 4u;
    reply({0x41, 0x0C, uint8_t(quarters >> 8), uint8_t(quarters)});
  }

  EcuKind kind;
  std::deque<Level> levels;
  std::deque<Incoming> incoming;
  Bytes request;
  bool session = false, fastWakeUpSeen = false, awaitingKeywordReply = false;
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

static void readsRpm(EcuKind kind) {
  SimulatedCar car(kind);
  KLineRpmSource source(car, KLineRpmSource::WakeUp::Slow);
  for (uint16_t rpm : {0, 850, 1726, 3000, 5500, 6000}) {
    car.rpm = rpm;
    const RpmReading reading = source.read();
    CHECK(reading.status == RpmStatus::Ok);
    CHECK(reading.rpm == rpm);
  }
  CHECK(car.wakeUps == 1);
  CHECK(car.anomaly.empty());
}

static void reportsAnAbsentEcu() {
  SimulatedCar car(EcuKind::Absent);
  KLineRpmSource source(car, KLineRpmSource::WakeUp::Slow);
  CHECK(source.read().status == RpmStatus::EcuUnreachable);
  CHECK(car.nowMs < 20000);
  std::printf("  calculateur muet : réponse en %.1f s\n", car.nowMs / 1000);
}

static void reportsBadWiring() {
  SimulatedCar car(EcuKind::Fast);
  car.hasEcho = false;
  KLineRpmSource source(car, KLineRpmSource::WakeUp::Slow);
  CHECK(source.read().status == RpmStatus::EcuUnreachable);
}

static void ignoresDamagedOrRefusedReplies() {
  SimulatedCar car(EcuKind::Fast);
  KLineRpmSource source(car, KLineRpmSource::WakeUp::Slow);
  CHECK(source.read().status == RpmStatus::Ok);
  car.corruptsReplies = true;
  CHECK(source.read().status == RpmStatus::NoData);
  car.corruptsReplies = false;
  CHECK(source.read().status == RpmStatus::Ok);
  car.refusesRequests = true;
  CHECK(source.read().status == RpmStatus::NoData);
}

static void recoversAfterIgnitionOff(EcuKind kind) {
  SimulatedCar car(kind);
  KLineRpmSource source(car, KLineRpmSource::WakeUp::Slow);
  CHECK(source.read().status == RpmStatus::Ok);
  car.ignitionOff();
  CHECK(source.read().status == RpmStatus::NoData);
  CHECK(source.read().status == RpmStatus::NoData);
  CHECK(source.read().status == RpmStatus::EcuUnreachable);
  car.ignitionOn(kind);
  const double before = car.nowMs;
  CHECK(source.read().status == RpmStatus::Ok);
  std::printf("  reprise après coupure du contact : %.2f s\n", (car.nowMs - before) / 1000);
  CHECK(car.nowMs - before < 3000);
  CHECK(car.anomaly.empty());
}

static void measuresReadingRate() {
  SimulatedCar car(EcuKind::Fast);
  KLineRpmSource source(car, KLineRpmSource::WakeUp::Slow);
  source.read();
  const double before = car.nowMs;
  for (int i = 0; i < 100; i++) source.read();
  std::printf("  cadence simulée : %.1f lectures par seconde\n", 100 / ((car.nowMs - before) / 1000));
}

static void triesTheOtherWakeUp() {
  for (const auto preferred : {KLineRpmSource::WakeUp::Fast, KLineRpmSource::WakeUp::Slow}) {
    for (const auto kind : {EcuKind::Fast, EcuKind::Slow}) {
      SimulatedCar car(kind);
      KLineRpmSource source(car, preferred);
      CHECK(source.read().status == RpmStatus::Ok);
      if (kind == EcuKind::Slow && preferred == KLineRpmSource::WakeUp::Slow) {
        std::printf("  première lecture sur la Twingo : %.1f s\n", car.nowMs / 1000);
      }
    }
  }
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

static void monitorForgetsOldValues() {
  RpmMonitor monitor;
  CHECK(!monitor.currentRpm(0));
  monitor.record({RpmStatus::Ok, 3000}, 1000);
  CHECK(monitor.currentRpm(1500) == 3000);
  CHECK(monitor.currentRpm(999) == 3000);
  monitor.record({RpmStatus::NoData, 0}, 1600);
  CHECK(monitor.currentRpm(1900) == 3000);  // un raté isolé ne fait pas clignoter
  CHECK(!monitor.currentRpm(2001));
  monitor.record({RpmStatus::Ok, 3100}, 2100);
  monitor.record({RpmStatus::EcuUnreachable, 0}, 2200);
  CHECK(!monitor.currentRpm(2201));
  CHECK(monitor.readingCount() == 4);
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
  const ShiftSettings standstillTest{ShiftProfile::StandstillTest, road.shiftRpm};
  ShiftLight light(thresholdsFor(road));
  CHECK(countLit(light.update(3200, 0)) == 0);
  light.use(thresholdsFor(standstillTest));
  CHECK(countLit(light.update(3200, 0)) == 6);
  light.use(thresholdsFor(road));
  CHECK(countLit(light.update(3200, 0)) == 0);
}

static void theOtherLampsFollowTheShiftRpm() {
  const ShiftSettings revvyEngine{ShiftProfile::Road, 7000};
  ShiftLight light(thresholdsFor(revvyEngine));
  CHECK(countLit(light.update(5000, 0)) == 0);
  CHECK(countLit(light.update(6990, 0)) == 5);
  CHECK(countLit(light.update(7000, 0)) == 6);

  // Des seuils trop proches se confondraient : un voyant ne s'éteint que 100 tr/min sous le sien.
  for (const uint16_t rpm : {MIN_SHIFT_RPM, DEFAULT_SHIFT_RPM, MAX_SHIFT_RPM}) {
    const ShiftThresholds thresholds = thresholdsFor({ShiftProfile::Road, rpm});
    for (size_t i = 1; i < LAMP_COUNT; i++) CHECK(thresholds[i] > thresholds[i - 1] + 100);
  }
}

static void sleepsOnlyWhenParked() {
  constexpr uint32_t DELAY = StandbyRule::DELAY_MS;
  constexpr uint32_t AFTER_A_NIGHT = 10 * 3600 * 1000;
  for (const uint32_t start : {uint32_t{0}, AFTER_A_NIGHT}) {
    StandbyRule rule;
    CHECK(!rule.mustSleep(false, start));  // réveil ou branchement : le temps de sortir le téléphone
    CHECK(!rule.mustSleep(false, start + DELAY - 1));
    CHECK(!rule.mustSleep(true, start + DELAY));
    CHECK(!rule.mustSleep(false, start + 2 * DELAY - 1));
    CHECK(rule.mustSleep(false, start + 2 * DELAY));
  }
}

static void wakesUpWhenTheEngineStarts() {
  EngineStartDetector car;
  // Moteur coupé, la batterie redescend lentement, puis les phares restés allumés la tirent.
  for (const uint32_t mv : {13200, 12900, 12700, 12600, 12250, 12600}) CHECK(!car.hasStarted(mv));
  CHECK(car.hasStarted(13900));

  // Une mesure fausse de 5 % ne change rien.
  EngineStartDetector pessimist;
  CHECK(!pessimist.hasStarted(11970));
  CHECK(pessimist.hasStarted(13205));

  // Le démarreur fait chuter la tension : la remontée suffit, sans attendre l'alternateur.
  EngineStartDetector cranking;
  for (const uint32_t mv : {12600, 9800}) CHECK(!cranking.hasStarted(mv));
  CHECK(cranking.hasStarted(12400));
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
  CHECK(describeDevice("voiture", "v3", {ShiftProfile::StandstillTest, 7000}) == "voiture\nv3\n1\n7000");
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
  measuresReadingRate();
  triesTheOtherWakeUp();
  logKeepsTheWakeUpAndTheLatest();
  framesForThePhone();
  shiftLightFollowsTheRpm();
  monitorForgetsOldValues();
  installsACompleteProgram();
  nothingIsWrittenWithoutTheButton();
  aStrangerCannotInterfere();
  refusesBadPrograms();
  survivesAnInterruption();
  toleratesAnEventNewerThanTheClockReading();
  canBeCancelled();
  shiftSettingsChangeTheThresholds();
  theOtherLampsFollowTheShiftRpm();
  sleepsOnlyWhenParked();
  wakesUpWhenTheEngineStarts();
  maintenanceMessages();
  std::printf("%d vérifications, tout est bon\n", checks);
}
