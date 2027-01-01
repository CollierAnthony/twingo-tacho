#pragma once

#include <Arduino.h>

#include <array>

#include "../domain/shift_light.h"

using LampPins = std::array<uint8_t, LAMP_COUNT>;

class LedBar {
 public:
  explicit LedBar(const LampPins& pins) : pins(pins) {}

  void begin() {
    for (const uint8_t pin : pins) {
      pinMode(pin, OUTPUT);
    }
  }

  // Allume chaque LED à tour de rôle : une LED muette ou mal placée saute aux yeux.
  void playStartupSweep() {
    constexpr uint32_t STEP_MS = 200;
    for (const uint8_t pin : pins) {
      digitalWrite(pin, HIGH);
      delay(STEP_MS);
      digitalWrite(pin, LOW);
    }
  }

  void show(const Lamps& lamps) {
    for (size_t i = 0; i < LAMP_COUNT; i++) {
      digitalWrite(pins[i], lamps[i] ? HIGH : LOW);
    }
  }

 private:
  LampPins pins;
};
