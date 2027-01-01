#pragma once

#include <Preferences.h>

#include "../domain/shift_profile.h"

// Retient le choix des voyants. Cette mémoire survit aux coupures de courant et aux
// mises à jour du programme.
class ShiftProfileMemory {
 public:
  ShiftProfile load() {
    preferences.begin(NAMESPACE, true);
    const uint8_t number = preferences.getUChar(KEY, static_cast<uint8_t>(ShiftProfile::Road));
    preferences.end();
    return shiftProfileFrom(number).value_or(ShiftProfile::Road);
  }

  void save(ShiftProfile profile) {
    preferences.begin(NAMESPACE, false);
    preferences.putUChar(KEY, static_cast<uint8_t>(profile));
    preferences.end();
  }

 private:
  static constexpr char NAMESPACE[] = "voyants";
  static constexpr char KEY[] = "profil";
  Preferences preferences;
};
