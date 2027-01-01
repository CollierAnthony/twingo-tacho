#include "kline_rpm_source.h"

namespace {

// Durées imposées par la norme ISO 14230, en millisecondes.
constexpr uint32_t IDLE_BEFORE_WAKE_UP_MS = 300;
constexpr uint32_t WAKE_UP_PULSE_MS = 25;
constexpr uint32_t PAUSE_BETWEEN_WAKE_UPS_MS = 2600;
constexpr uint32_t SLOW_BIT_MS = 200;  // 5 bits par seconde
constexpr uint32_t PAUSE_BEFORE_REQUEST_MS = 55;
constexpr uint32_t PAUSE_BETWEEN_BYTES_MS = 5;
constexpr uint32_t PAUSE_BEFORE_KEYWORD_REPLY_MS = 30;

// Délais d'attente, un peu plus larges que la norme.
constexpr uint32_t ECHO_TIMEOUT_MS = 10;
constexpr uint32_t FIRST_BYTE_TIMEOUT_MS = 150;
constexpr uint32_t NEXT_BYTE_TIMEOUT_MS = 30;
constexpr uint32_t SYNC_TIMEOUT_MS = 350;

constexpr uint8_t START_COMMUNICATION = 0x81;
constexpr uint8_t START_ACCEPTED = 0xC1;
constexpr uint8_t CURRENT_DATA = 0x01;
constexpr uint8_t CURRENT_DATA_REPLY = 0x41;
constexpr uint8_t ENGINE_RPM = 0x0C;

constexpr uint8_t OBD_ADDRESS = 0x33;
constexpr uint8_t SYNC_BYTE = 0x55;
constexpr uint8_t KWP2000_KEYWORD = 0x8F;

constexpr int MAX_MISSED_REPLIES = 2;

uint8_t inverted(int byte) { return static_cast<uint8_t>(~byte); }

}  // namespace

RpmReading KLineRpmSource::read() {
  if (!isConnected && !connect()) {
    return {RpmStatus::EcuUnreachable, 0};
  }

  bus.stayIdle(PAUSE_BEFORE_REQUEST_MS);
  const Bytes reply = exchange({CURRENT_DATA, ENGINE_RPM});

  const bool isRpm = reply.size() == 4 && reply[0] == CURRENT_DATA_REPLY && reply[1] == ENGINE_RPM;
  if (!isRpm) {
    missedReplies++;
    // Contact coupé ou fil débranché : la prochaine lecture rouvrira le dialogue.
    isConnected = missedReplies < MAX_MISSED_REPLIES;
    return {RpmStatus::NoData, 0};
  }

  missedReplies = 0;
  return {RpmStatus::Ok, static_cast<uint16_t>((reply[2] * 256 + reply[3]) / 4)};
}

bool KLineRpmSource::connect() {
  missedReplies = 0;

  if (wakeUp(preferredWakeUp)) {
    return true;
  }
  if (isWakeUpConfirmed) {
    return false;
  }
  bus.stayIdle(PAUSE_BETWEEN_WAKE_UPS_MS);
  return wakeUp(preferredWakeUp == WakeUp::Fast ? WakeUp::Slow : WakeUp::Fast);
}

bool KLineRpmSource::wakeUp(WakeUp method) {
  bus.stayIdle(IDLE_BEFORE_WAKE_UP_MS);
  isConnected = method == WakeUp::Fast ? wakeUpFast() : wakeUpSlowly();

  if (isConnected) {
    isWakeUpConfirmed = true;
    preferredWakeUp = method;
  }
  return isConnected;
}

bool KLineRpmSource::wakeUpFast() {
  bus.holdLow(WAKE_UP_PULSE_MS);
  bus.stayIdle(WAKE_UP_PULSE_MS);

  const Bytes reply = exchange({START_COMMUNICATION});
  return !reply.empty() && reply[0] == START_ACCEPTED;
}

bool KLineRpmSource::wakeUpSlowly() {
  // L'adresse part bit par bit, le plus petit en premier, trop lentement
  // pour le port série : on pilote le fil à la main.
  bus.holdLow(SLOW_BIT_MS);
  for (int bit = 0; bit < 8; bit++) {
    const bool isHigh = (OBD_ADDRESS >> bit) & 1;
    if (isHigh) {
      bus.stayIdle(SLOW_BIT_MS);
    } else {
      bus.holdLow(SLOW_BIT_MS);
    }
  }
  bus.discardReceived();

  if (bus.receive(SLOW_BIT_MS + SYNC_TIMEOUT_MS) != SYNC_BYTE) {
    return false;
  }
  const int firstKeyword = bus.receive(NEXT_BYTE_TIMEOUT_MS);
  const int secondKeyword = bus.receive(NEXT_BYTE_TIMEOUT_MS);
  if (firstKeyword == KLineBus::NOTHING_RECEIVED || secondKeyword != KWP2000_KEYWORD) {
    return false;
  }

  bus.stayIdle(PAUSE_BEFORE_KEYWORD_REPLY_MS);
  if (!sendAndCheckEcho(inverted(secondKeyword))) {
    return false;
  }
  return bus.receive(FIRST_BYTE_TIMEOUT_MS) == inverted(OBD_ADDRESS);
}

Bytes KLineRpmSource::exchange(const Bytes& payload) {
  bus.discardReceived();

  const Bytes request = kwp::buildRequest(payload);
  for (size_t i = 0; i < request.size(); i++) {
    if (i > 0) {
      bus.stayIdle(PAUSE_BETWEEN_BYTES_MS);
    }
    if (!sendAndCheckEcho(request[i])) {
      return {};
    }
  }
  return kwp::extractPayload(receiveFrame());
}

// Un seul fil pour parler et écouter : on entend toujours ce qu'on vient de dire.
// Si l'écho manque, c'est le câblage qu'il faut revoir, pas la voiture.
bool KLineRpmSource::sendAndCheckEcho(uint8_t byte) {
  bus.send(byte);
  return bus.receive(ECHO_TIMEOUT_MS) == byte;
}

Bytes KLineRpmSource::receiveFrame() {
  const int firstByte = bus.receive(FIRST_BYTE_TIMEOUT_MS);
  if (firstByte == KLineBus::NOTHING_RECEIVED) {
    return {};
  }

  Bytes frame = {static_cast<uint8_t>(firstByte)};
  const size_t size = kwp::expectedSize(frame[0]);
  while (frame.size() < size) {
    const int byte = bus.receive(NEXT_BYTE_TIMEOUT_MS);
    if (byte == KLineBus::NOTHING_RECEIVED) {
      return {};
    }
    frame.push_back(static_cast<uint8_t>(byte));
  }
  return frame;
}
