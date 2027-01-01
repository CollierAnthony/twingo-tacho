#pragma once

#include <cstdint>
#include <vector>

using Bytes = std::vector<uint8_t>;

// Mise en forme des messages KWP2000 (ISO 14230), sans rien savoir du câblage.
//   [0xC0 + longueur] [0x33 : tout calculateur] [0xF1 : nous] [données] [somme]
namespace kwp {

constexpr size_t HEADER_SIZE = 3;
constexpr size_t CHECKSUM_SIZE = 1;

Bytes buildRequest(const Bytes& payload);

// Longueur totale annoncée par le premier octet d'une réponse, 0 s'il est invalide.
size_t expectedSize(uint8_t firstByte);

// Données utiles d'une réponse, ou un vecteur vide si elle est abîmée.
Bytes extractPayload(const Bytes& frame);

}  // namespace kwp
