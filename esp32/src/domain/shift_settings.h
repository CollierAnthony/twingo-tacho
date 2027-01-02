#pragma once

#include <array>
#include <cstdint>
#include <optional>

#include "shift_light.h"

// Réglage des voyants, choisi sur le téléphone. Il ne suppose rien de la voiture.

// Les numéros sont gardés en mémoire et envoyés au téléphone : ne pas les renuméroter.
enum class ShiftProfile : uint8_t {
  Road = 0,
  StandstillTest = 1,  // à l'arrêt, sans faire hurler le moteur
};

constexpr uint16_t MIN_SHIFT_RPM = 3000;
constexpr uint16_t MAX_SHIFT_RPM = 9000;
// La Twingo 1.2 de 60 ch coupe à 5500 : il faut le temps de réagir avant.
constexpr uint16_t DEFAULT_SHIFT_RPM = 5000;

// Un moteur froid est mal graissé : on fait passer la vitesse plus tôt.
constexpr int WARM_ENGINE_CELSIUS = 60;
constexpr uint16_t COLD_SHIFT_RPM = 3500;

struct ShiftSettings {
  ShiftProfile profile = ShiftProfile::Road;
  bool protectsColdEngine = true;
  // Le régime où passer la vitesse : tout clignote. Les voyants d'avant s'en déduisent.
  uint16_t shiftRpm = DEFAULT_SHIFT_RPM;
};

constexpr bool operator==(const ShiftSettings& a, const ShiftSettings& b) {
  return a.profile == b.profile && a.shiftRpm == b.shiftRpm && a.protectsColdEngine == b.protectsColdEngine;
}

constexpr ShiftThresholds thresholdsFor(const ShiftSettings& settings, bool isEngineCold = false) {
  if (settings.profile == ShiftProfile::StandstillTest) {
    return {1200, 1600, 2000, 2400, 2800, 3200};
  }
  // De plus en plus serrés : on sent venir le changement de vitesse.
  constexpr std::array<uint8_t, LAMP_COUNT> PERCENTS = {73, 80, 85, 91, 95, 100};
  const bool mustShiftEarly = isEngineCold && settings.protectsColdEngine && settings.shiftRpm > COLD_SHIFT_RPM;
  const uint16_t shiftRpm = mustShiftEarly ? COLD_SHIFT_RPM : settings.shiftRpm;
  ShiftThresholds thresholds{};
  for (size_t i = 0; i < LAMP_COUNT; i++) {
    thresholds[i] = static_cast<uint16_t>(shiftRpm * PERCENTS[i] / 100);
  }
  return thresholds;
}

constexpr std::optional<ShiftProfile> shiftProfileFrom(uint8_t number) {
  if (number > static_cast<uint8_t>(ShiftProfile::StandstillTest)) {
    return std::nullopt;
  }
  return static_cast<ShiftProfile>(number);
}

constexpr std::optional<uint16_t> shiftRpmFrom(uint16_t rpm) {
  if (rpm < MIN_SHIFT_RPM || rpm > MAX_SHIFT_RPM) {
    return std::nullopt;
  }
  return rpm;
}
