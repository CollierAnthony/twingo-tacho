#pragma once

#include <cstdint>
#include <optional>
#include <vector>

#include "kwp_frame.h"

enum class EngineStatus {
  Ok,
  NoReply,      // pas de réponse à cette question
  Unreachable,  // le calculateur ne répond plus du tout
};

struct EngineReading {
  EngineStatus status;
  // Vides si la question portait sur autre chose.
  std::optional<uint16_t> rpm;
  std::optional<int> coolantCelsius;
  // Telles que la voiture les a données, pour le téléphone.
  std::vector<Bytes> replies;
};

// D'où viennent les mesures ? Le reste du programme n'a pas à le savoir.
class EngineSource {
 public:
  virtual ~EngineSource() = default;
  virtual EngineReading read(uint32_t nowMs) = 0;
};
