#pragma once

#include <Arduino.h>

// Le bouton BOOT déjà soudé sur la carte. Tenu pendant l'allumage, il bloque le
// démarrage ; une fois le programme lancé, c'est un bouton comme un autre.
class BootButton {
 public:
  void begin() { pinMode(BOOT_PIN, INPUT_PULLUP); }

  // Vrai une seule fois par appui : un bouton resté enfoncé ne compte pas.
  bool wasJustPressed() {
    const bool isPressed = digitalRead(BOOT_PIN) == LOW;
    const bool isNewPress = isPressed && !wasPressed;
    wasPressed = isPressed;
    return isNewPress;
  }

 private:
  bool wasPressed = false;
};
