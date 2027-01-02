#pragma once

#include <Arduino.h>

// Le bouton BOOT déjà soudé sur la carte. Tenu pendant l'allumage, il bloque le
// démarrage ; une fois le programme lancé, c'est un bouton comme un autre.
class BootButton {
 public:
  void begin() { pinMode(BOOT_PIN, INPUT_PULLUP); }

  bool isPressed() const { return digitalRead(BOOT_PIN) == LOW; }

  // Vrai une seule fois par appui : un bouton resté enfoncé ne compte pas.
  bool wasJustPressed() {
    const bool isPressedNow = isPressed();
    const bool isNewPress = isPressedNow && !wasPressed;
    wasPressed = isPressedNow;
    return isNewPress;
  }

 private:
  bool wasPressed = false;
};
