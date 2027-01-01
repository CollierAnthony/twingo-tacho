#include "rpm_monitor.h"

namespace {

constexpr uint32_t MAX_AGE_MS = 1000;

}  // namespace

void RpmMonitor::record(const RpmReading& reading, uint32_t nowMs) {
  const std::lock_guard<std::mutex> lock(mutex);
  count++;

  if (reading.status == RpmStatus::Ok) {
    lastRpm = reading.rpm;
    lastRpmAtMs = nowMs;
    hasRpm = true;
  }
  if (reading.status == RpmStatus::EcuUnreachable) {
    hasRpm = false;
  }
}

std::optional<uint16_t> RpmMonitor::currentRpm(uint32_t nowMs) const {
  const std::lock_guard<std::mutex> lock(mutex);
  // En entier signé : la valeur a pu être enregistrée juste après la lecture de l'heure.
  const auto ageMs = static_cast<int32_t>(nowMs - lastRpmAtMs);
  if (!hasRpm || ageMs > static_cast<int32_t>(MAX_AGE_MS)) {
    return std::nullopt;
  }
  return lastRpm;
}

uint32_t RpmMonitor::readingCount() const {
  const std::lock_guard<std::mutex> lock(mutex);
  return count;
}
