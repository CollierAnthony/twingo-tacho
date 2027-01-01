#pragma once

#include <cstdint>
#include <mutex>
#include <optional>

#include "rpm_source.h"

// Dernier régime connu, partagé entre la lecture de la voiture, les LED et le
// téléphone, qui tournent en parallèle. D'où le verrou.
class RpmMonitor {
 public:
  void record(const RpmReading& reading, uint32_t nowMs);

  // Vide si le moteur ne répond pas, ou si la dernière valeur a plus d'une seconde :
  // mieux vaut ne rien afficher qu'un régime périmé.
  std::optional<uint16_t> currentRpm(uint32_t nowMs) const;

  uint32_t readingCount() const;

 private:
  mutable std::mutex mutex;
  uint16_t lastRpm = 0;
  uint32_t lastRpmAtMs = 0;
  bool hasRpm = false;
  uint32_t count = 0;
};
