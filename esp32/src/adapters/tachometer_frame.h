#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>

// Message envoyé au téléphone, sur 4 octets :
//   0      1 si le régime est connu, 0 si le moteur ne répond pas
//   1 et 2 régime en tr/min, octet de poids faible d'abord
//   3      nombre de voyants allumés
// L'appli le décode dans tachometerFrame.ts : les deux changent ensemble.
using TachometerFrame = std::array<uint8_t, 4>;

inline TachometerFrame encodeTachometerFrame(std::optional<uint16_t> rpm, size_t litLamps) {
  if (!rpm) {
    return {0, 0, 0, 0};
  }
  return {1, static_cast<uint8_t>(*rpm & 0xFF), static_cast<uint8_t>(*rpm >> 8), static_cast<uint8_t>(litLamps)};
}
