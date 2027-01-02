#include "kline_car_link.h"

#include "obd.h"

namespace {

// Durées imposées par la norme ISO 14230, en millisecondes.
constexpr uint32_t IDLE_BEFORE_WAKE_UP_MS = 300;
constexpr uint32_t WAKE_UP_PULSE_MS = 25;
constexpr uint32_t PAUSE_BETWEEN_WAKE_UPS_MS = 2600;
constexpr uint32_t SLOW_BIT_MS = 200;  // 5 bits par seconde
constexpr uint32_t PAUSE_BEFORE_KEYWORD_REPLY_MS = 30;
constexpr uint32_t NORMAL_PAUSE_BETWEEN_BYTES_MS = 5;

// Délais d'attente, un peu plus larges que la norme.
constexpr uint32_t ECHO_TIMEOUT_MS = 10;
constexpr uint32_t FIRST_BYTE_TIMEOUT_MS = 150;
constexpr uint32_t NEXT_BYTE_TIMEOUT_MS = 30;
constexpr uint32_t NEXT_REPLY_TIMEOUT_MS = 70;
constexpr uint32_t SYNC_TIMEOUT_MS = 350;

constexpr uint8_t START_COMMUNICATION = 0x81;
constexpr uint8_t START_ACCEPTED = 0xC1;

constexpr uint8_t OBD_ADDRESS = 0x33;
constexpr uint8_t SYNC_BYTE = 0x55;
constexpr uint8_t KWP2000_KEYWORD = 0x8F;

// Deux ratés de suite arrivent sans panne : une question trop rapide, puis une question sans réponse.
constexpr int MAX_MISSED_REPLIES = 3;

uint8_t inverted(int byte) { return static_cast<uint8_t>(~byte); }

}  // namespace

CarAnswer KLineCarLink::ask(const Bytes& question) {
  if (!isConnected && !connect()) {
    return {LinkStatus::Unreachable, {}};
  }

  const RequestPauses pauses = pacing.pauses();
  bus.stayIdle(pauses.beforeRequestMs);

  CarAnswer answer{LinkStatus::NoReply, {}};
  if (send(question, pauses.betweenBytesMs)) {
    Bytes reply = receiveReply(FIRST_BYTE_TIMEOUT_MS);
    // Les défauts arrivent trois par trois, chaque groupe dans sa propre réponse.
    const bool mayHaveMore = question[0] == obd::STORED_FAULTS;
    while (!reply.empty()) {
      answer.replies.push_back(reply);
      reply = mayHaveMore ? receiveReply(NEXT_REPLY_TIMEOUT_MS) : Bytes{};
    }
  }

  if (answer.replies.empty()) {
    // Un silence sur les défauts ne prouve rien : toutes les voitures n'y répondent pas.
    if (question[0] == obd::CURRENT_DATA) {
      pacing.failed();
    }
    missedReplies++;
    // Contact coupé ou fil débranché : la prochaine question rouvrira le dialogue.
    isConnected = missedReplies < MAX_MISSED_REPLIES;
    return answer;
  }

  pacing.succeeded();
  missedReplies = 0;
  answer.status = LinkStatus::Ok;
  return answer;
}

bool KLineCarLink::connect() {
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

bool KLineCarLink::wakeUp(WakeUp method) {
  bus.stayIdle(IDLE_BEFORE_WAKE_UP_MS);
  isConnected = method == WakeUp::Fast ? wakeUpFast() : wakeUpSlowly();

  if (isConnected) {
    isWakeUpConfirmed = true;
    preferredWakeUp = method;
  }
  return isConnected;
}

bool KLineCarLink::wakeUpFast() {
  bus.holdLow(WAKE_UP_PULSE_MS);
  bus.stayIdle(WAKE_UP_PULSE_MS);

  const Bytes reply = send({START_COMMUNICATION}, NORMAL_PAUSE_BETWEEN_BYTES_MS) ? receiveReply(FIRST_BYTE_TIMEOUT_MS) : Bytes{};
  return !reply.empty() && reply[0] == START_ACCEPTED;
}

bool KLineCarLink::wakeUpSlowly() {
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

bool KLineCarLink::send(const Bytes& payload, uint32_t pauseBetweenBytesMs) {
  bus.discardReceived();

  const Bytes request = kwp::buildRequest(payload);
  for (size_t i = 0; i < request.size(); i++) {
    if (i > 0 && pauseBetweenBytesMs > 0) {
      bus.stayIdle(pauseBetweenBytesMs);
    }
    if (!sendAndCheckEcho(request[i])) {
      return false;
    }
  }
  return true;
}

// Un seul fil pour parler et écouter : on entend toujours ce qu'on vient de dire.
// Si l'écho manque, c'est le câblage qu'il faut revoir, pas la voiture.
bool KLineCarLink::sendAndCheckEcho(uint8_t byte) {
  bus.send(byte);
  return bus.receive(ECHO_TIMEOUT_MS) == byte;
}

// Données utiles de la prochaine réponse, ou un vecteur vide.
Bytes KLineCarLink::receiveReply(uint32_t firstByteTimeoutMs) {
  const int firstByte = bus.receive(firstByteTimeoutMs);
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
  return kwp::extractPayload(frame);
}
