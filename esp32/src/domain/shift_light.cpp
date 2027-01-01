#include "shift_light.h"

namespace {

// Un voyant allumé ne s'éteint que 100 tr/min sous son seuil. Sans cette marge,
// il tremblerait dès que le régime hésite autour de la valeur.
constexpr uint16_t HYSTERESIS_RPM = 100;
constexpr uint32_t SHIFT_BLINK_MS = 100;
constexpr uint32_t SEARCH_BLINK_MS = 500;

bool isOnPhase(uint32_t nowMs, uint32_t stepMs) { return (nowMs / stepMs) % 2 == 0; }

}  // namespace

Lamps ShiftLight::update(std::optional<uint16_t> rpm, uint32_t nowMs) {
  Lamps lamps{};

  if (!rpm) {
    litCount = 0;
    lamps[0] = isOnPhase(nowMs, SEARCH_BLINK_MS);
    return lamps;
  }

  litCount = countLitLamps(*rpm);
  const bool mustShift = litCount == LAMP_COUNT;
  const bool isVisible = !mustShift || isOnPhase(nowMs, SHIFT_BLINK_MS);

  for (size_t i = 0; i < litCount; i++) {
    lamps[i] = isVisible;
  }
  return lamps;
}

size_t ShiftLight::countLitLamps(uint16_t rpm) const {
  size_t count = 0;
  for (size_t i = 0; i < LAMP_COUNT; i++) {
    const bool wasLit = i < litCount;
    const uint16_t limit = wasLit ? thresholds[i] - HYSTERESIS_RPM : thresholds[i];
    if (rpm >= limit) {
      count++;
    }
  }
  return count;
}
