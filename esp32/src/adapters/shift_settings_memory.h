#pragma once

#include <Preferences.h>

#include "../domain/shift_settings.h"

// Retient le réglage des voyants. Cette mémoire survit aux coupures de courant et aux
// mises à jour du programme.
class ShiftSettingsMemory {
 public:
  ShiftSettings load() {
    constexpr ShiftSettings DEFAULTS;
    preferences.begin(NAMESPACE, true);
    const uint8_t profile = preferences.getUChar(PROFILE_KEY, static_cast<uint8_t>(DEFAULTS.profile));
    const uint16_t shiftRpm = preferences.getUShort(SHIFT_RPM_KEY, DEFAULTS.shiftRpm);
    const bool protectsColdEngine = preferences.getBool(COLD_KEY, DEFAULTS.protectsColdEngine);
    preferences.end();
    return {shiftProfileFrom(profile).value_or(DEFAULTS.profile), protectsColdEngine,
            shiftRpmFrom(shiftRpm).value_or(DEFAULTS.shiftRpm)};
  }

  void save(const ShiftSettings& settings) {
    preferences.begin(NAMESPACE, false);
    preferences.putUChar(PROFILE_KEY, static_cast<uint8_t>(settings.profile));
    preferences.putUShort(SHIFT_RPM_KEY, settings.shiftRpm);
    preferences.putBool(COLD_KEY, settings.protectsColdEngine);
    preferences.end();
  }

 private:
  static constexpr char NAMESPACE[] = "voyants";
  static constexpr char PROFILE_KEY[] = "profil";
  static constexpr char SHIFT_RPM_KEY[] = "regime";
  static constexpr char COLD_KEY[] = "froid";
  Preferences preferences;
};
