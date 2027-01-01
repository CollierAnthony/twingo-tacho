#pragma once

#include <cstdint>

// S'endormir se fait en deux temps. fallAsleep() redémarre l'ESP32 : le Bluetooth et le
// dialogue avec la voiture s'arrêtent net, sans rien avoir à démonter. Au démarrage,
// wasPutToSleep() dit s'il faut continuer à dormir, par siestes, avant d'aller plus loin.
[[noreturn]] void fallAsleep();
bool wasPutToSleep();

// Le bouton BOOT interrompt la sieste.
void nap(uint32_t durationMs);
