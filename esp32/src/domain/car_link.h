#pragma once

#include <vector>

#include "kwp_frame.h"

enum class LinkStatus {
  Ok,
  NoReply,      // pas de réponse, ou abîmée
  Unreachable,  // impossible d'ouvrir le dialogue avec le calculateur
};

struct CarAnswer {
  LinkStatus status;
  // Une seule réponse en général. Les codes défaut peuvent en demander plusieurs.
  std::vector<Bytes> replies;
};

// De quoi poser une question à la voiture, quel que soit le fil : ligne K, bientôt CAN.
// Questions et réponses sont celles de la norme OBD : `01 0C`, puis `41 0C 0F A0`.
class CarLink {
 public:
  virtual ~CarLink() = default;
  virtual CarAnswer ask(const Bytes& question) = 0;
};
