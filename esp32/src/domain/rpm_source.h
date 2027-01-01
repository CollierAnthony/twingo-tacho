#pragma once

#include <cstdint>

enum class RpmStatus {
  Ok,
  NoData,          // le moteur n'a pas répondu à cette demande
  EcuUnreachable,  // impossible d'ouvrir le dialogue avec le calculateur
};

struct RpmReading {
  RpmStatus status;
  uint16_t rpm;
};

// D'où vient le régime ? Le reste du programme n'a pas à le savoir.
class RpmSource {
 public:
  virtual ~RpmSource() = default;
  virtual RpmReading read() = 0;
};
