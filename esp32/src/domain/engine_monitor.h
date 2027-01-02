#pragma once

#include <cstdint>
#include <mutex>
#include <optional>

#include "engine_source.h"

// Ce qu'on sait du moteur en ce moment, partagé entre la lecture de la voiture, les LED
// et le téléphone, qui tournent en parallèle. D'où le verrou.
class EngineMonitor {
 public:
  void record(const EngineReading& reading, uint32_t nowMs);

  // Vide si le moteur ne répond pas, ou si la dernière valeur a plus d'une seconde :
  // mieux vaut ne rien afficher qu'un régime périmé.
  std::optional<uint16_t> currentRpm(uint32_t nowMs) const;

  // Faux tant que la température est inconnue : toutes les voitures ne la donnent pas.
  bool isCold() const;

 private:
  mutable std::mutex mutex;
  uint16_t lastRpm = 0;
  uint32_t lastRpmAtMs = 0;
  bool hasRpm = false;
  bool isEngineCold = false;
};
