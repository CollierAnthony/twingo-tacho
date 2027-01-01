#pragma once

#include <cstdint>

// Le temps écoulé depuis un événement, quand une autre tâche a pu le dater.
//
// L'événement est parfois plus récent que `nowMs` : une tâche lit l'heure, l'autre
// enregistre l'événement, puis la première compare. Une soustraction sans signe
// donnerait alors 49 jours au lieu de zéro.
constexpr uint32_t elapsedMs(uint32_t eventAtMs, uint32_t nowMs) {
  const auto difference = static_cast<int32_t>(nowMs - eventAtMs);
  return difference > 0 ? static_cast<uint32_t>(difference) : 0;
}
