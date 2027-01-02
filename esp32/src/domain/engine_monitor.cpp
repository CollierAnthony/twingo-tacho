#include "engine_monitor.h"

#include "elapsed_time.h"
#include "shift_settings.h"

namespace {

constexpr uint32_t MAX_AGE_MS = 1000;
// Sans cette marge, le réglage hésiterait quand la température tourne autour de la limite.
constexpr int HYSTERESIS_CELSIUS = 5;

}  // namespace

void EngineMonitor::record(const EngineReading& reading, uint32_t nowMs) {
  const std::lock_guard<std::mutex> lock(mutex);

  if (reading.rpm) {
    lastRpm = *reading.rpm;
    lastRpmAtMs = nowMs;
    hasRpm = true;
  }
  if (reading.coolantCelsius) {
    const int limit = isEngineCold ? WARM_ENGINE_CELSIUS : WARM_ENGINE_CELSIUS - HYSTERESIS_CELSIUS;
    isEngineCold = *reading.coolantCelsius < limit;
  }
  if (reading.status == EngineStatus::Unreachable) {
    hasRpm = false;
    isEngineCold = false;
  }
}

std::optional<uint16_t> EngineMonitor::currentRpm(uint32_t nowMs) const {
  const std::lock_guard<std::mutex> lock(mutex);
  if (!hasRpm || elapsedMs(lastRpmAtMs, nowMs) > MAX_AGE_MS) {
    return std::nullopt;
  }
  return lastRpm;
}

bool EngineMonitor::isCold() const {
  const std::lock_guard<std::mutex> lock(mutex);
  return isEngineCold;
}
