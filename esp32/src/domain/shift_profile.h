#pragma once

#include <cstdint>
#include <optional>

#include "shift_light.h"

// À quels régimes les voyants s'allument. Les numéros sont gardés en mémoire et
// envoyés au téléphone : ne pas les renuméroter.
enum class ShiftProfile : uint8_t {
  Road = 0,
  StandstillTest = 1,  // à l'arrêt, sans faire hurler le moteur
};

constexpr ShiftThresholds thresholdsFor(ShiftProfile profile) {
  return profile == ShiftProfile::StandstillTest ? ShiftThresholds{1200, 1600, 2000, 2400, 2800, 3200}
                                                 : ShiftThresholds{4000, 4400, 4700, 5000, 5250, 5500};
}

constexpr std::optional<ShiftProfile> shiftProfileFrom(uint8_t number) {
  if (number > static_cast<uint8_t>(ShiftProfile::StandstillTest)) {
    return std::nullopt;
  }
  return static_cast<ShiftProfile>(number);
}
