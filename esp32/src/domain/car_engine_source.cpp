#include "car_engine_source.h"

#include "obd.h"

namespace {

bool isCurrent(const Bytes& reply, uint8_t pid, size_t size) {
  return reply.size() == size && reply[0] == obd::CURRENT_DATA + obd::REPLY_OFFSET && reply[1] == pid;
}

// `41 0C A B` : le régime, en quarts de tour par minute.
std::optional<uint16_t> rpmIn(const Bytes& reply) {
  if (!isCurrent(reply, obd::ENGINE_RPM, 4)) {
    return std::nullopt;
  }
  return static_cast<uint16_t>((reply[2] * 256 + reply[3]) / 4);
}

// `41 05 A` : la température d'eau, décalée de 40 pour pouvoir être négative.
std::optional<int> coolantIn(const Bytes& reply) {
  if (!isCurrent(reply, obd::COOLANT_TEMPERATURE, 3)) {
    return std::nullopt;
  }
  return reply[2] - 40;
}

}  // namespace

EngineReading CarEngineSource::read(uint32_t nowMs) {
  const Bytes question = schedule.next(nowMs, lastRpm >= closeWatchRpm);
  const CarAnswer answer = link.ask(question);

  if (answer.status == LinkStatus::Unreachable) {
    schedule.startOver();
    lastRpm = 0;
    return {EngineStatus::Unreachable, std::nullopt, std::nullopt, {}};
  }

  EngineReading reading{EngineStatus::NoReply, std::nullopt, std::nullopt, {}};
  for (const Bytes& reply : answer.replies) {
    if (!obd::answers(reply, question)) {
      continue;  // un refus, par exemple : `7F 01 12`
    }
    schedule.answered(question, reply);
    reading.status = EngineStatus::Ok;
    reading.replies.push_back(reply);
    if (const auto rpm = rpmIn(reply)) {
      reading.rpm = rpm;
      lastRpm = *rpm;
    }
    if (const auto coolant = coolantIn(reply)) {
      reading.coolantCelsius = coolant;
    }
  }
  if (reading.status != EngineStatus::Ok) {
    schedule.unanswered(question);
  }
  return reading;
}
