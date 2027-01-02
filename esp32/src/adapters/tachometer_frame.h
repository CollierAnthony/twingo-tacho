#pragma once

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <optional>

#include "../domain/reply_outbox.h"

// Message envoyé au téléphone :
//   0        1 si le régime est connu, 0 si le moteur ne répond pas
//   1 et 2   régime en tr/min, octet de poids faible d'abord
//   3        nombre de voyants allumés
// puis, seulement si la voiture vient de répondre :
//   4 et 5   l'heure de la réponse en millisecondes, qui repart de zéro toutes les 65 s
//   6 et +   la réponse, telle que la voiture l'a donnée : `41 0D 50`
// L'appli le décode dans tachometerFrame.ts : les deux changent ensemble.
using TachometerFrame = Bytes;

// Ce que tout téléphone accepte d'un coup, sans négocier plus.
constexpr size_t MAX_TACHOMETER_FRAME_SIZE = 20;

inline TachometerFrame encodeTachometerFrame(std::optional<uint16_t> rpm, size_t litLamps,
                                             const std::optional<TimedReply>& reply = std::nullopt) {
  TachometerFrame frame = {0, 0, 0, 0};
  if (rpm) {
    frame = {1, static_cast<uint8_t>(*rpm & 0xFF), static_cast<uint8_t>(*rpm >> 8), static_cast<uint8_t>(litLamps)};
  }
  if (reply) {
    frame.push_back(static_cast<uint8_t>(reply->atMs & 0xFF));
    frame.push_back(static_cast<uint8_t>(reply->atMs >> 8 & 0xFF));
    const size_t length = std::min(reply->bytes.size(), MAX_TACHOMETER_FRAME_SIZE - frame.size());
    frame.insert(frame.end(), reply->bytes.begin(), reply->bytes.begin() + length);
  }
  return frame;
}
