#pragma once

#include <algorithm>
#include <cstdint>
#include <optional>

// Voiture garée, la prise OBD reste alimentée : le boîtier doit s'endormir tout seul
// pour ne pas vider la batterie, puis se réveiller quand le moteur démarre.

class StandbyRule {
 public:
  static constexpr uint32_t DELAY_MS = 3 * 60 * 1000;

  // « Utile » : le moteur répond, ou un téléphone est connecté.
  // Le décompte part du premier appel, pas de zéro : l'horloge tourne aussi pendant les siestes.
  bool mustSleep(bool isUseful, uint32_t nowMs) {
    if (isUseful || !lastUsefulAtMs) {
      lastUsefulAtMs = nowMs;
    }
    return nowMs - *lastUsefulAtMs >= DELAY_MS;
  }

 private:
  std::optional<uint32_t> lastUsefulAtMs;
};

// Reconnaît le démarrage à la tension de la batterie : l'alternateur la fait monter
// de plus d'un volt. On compare à la plus basse déjà vue, et non à une valeur fixe :
// la mesure peut se tromper de 5 %, mais toujours dans le même sens.
class EngineStartDetector {
 public:
  static constexpr uint32_t ALTERNATOR_RISE_MV = 600;

  bool hasStarted(uint32_t batteryMv) {
    lowestMv = std::min(lowestMv, batteryMv);
    return batteryMv - lowestMv >= ALTERNATOR_RISE_MV;
  }

 private:
  uint32_t lowestMv = UINT32_MAX;
};
