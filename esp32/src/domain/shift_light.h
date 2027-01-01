#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>

constexpr size_t LAMP_COUNT = 6;

using Lamps = std::array<bool, LAMP_COUNT>;
using ShiftThresholds = std::array<uint16_t, LAMP_COUNT>;  // en tr/min, croissants

// Décide quels voyants allumer pour un régime donné. Ne connaît ni broche ni LED.
class ShiftLight {
 public:
  explicit ShiftLight(const ShiftThresholds& thresholds) : thresholds(thresholds) {}

  void use(const ShiftThresholds& newThresholds) { thresholds = newThresholds; }

  // Sans régime connu, le premier voyant bat lentement : « je cherche le moteur ».
  Lamps update(std::optional<uint16_t> rpm, uint32_t nowMs);

  // Voyants mérités par le dernier régime, sans tenir compte du clignotement.
  size_t litLamps() const { return litCount; }

 private:
  size_t countLitLamps(uint16_t rpm) const;

  ShiftThresholds thresholds;
  size_t litCount = 0;
};
