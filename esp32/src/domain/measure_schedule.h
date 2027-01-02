#pragma once

#include <cstdint>
#include <vector>

#include "kwp_frame.h"

// Décide quoi demander ensuite à la voiture, une question à la fois.
// Le régime passe avant tout, et encore plus près du changement de vitesse. Les autres
// mesures se partagent le reste, chacune à son rythme : la température bouge lentement.
//
// Les questions sont écrites ici, et nulle part ailleurs : rien de ce qui vient du
// téléphone ne peut en ajouter une.
class MeasureSchedule {
 public:
  MeasureSchedule();

  Bytes next(uint32_t nowMs, bool isRpmUrgent);
  void answered(const Bytes& question, const Bytes& reply);
  void unanswered(const Bytes& question);

  // Nouveau dialogue : une mesure abandonnée mérite un nouvel essai.
  void startOver();

 private:
  struct Entry {
    Bytes question;
    uint32_t periodMs;
    uint32_t askedAtMs = 0;
    bool wasAsked = false;
    int misses = 0;
  };

  bool isWorthAsking(const Entry& entry) const;
  bool isSupported(uint8_t pid) const;
  Entry* mostOverdue(uint32_t nowMs);

  std::vector<Entry> entries;
  std::vector<uint8_t> supportedPids;
  int rpmInARow = 0;
  uint8_t faultCount = 0;
};
