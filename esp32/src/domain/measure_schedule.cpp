#include "measure_schedule.h"

#include <algorithm>

#include "elapsed_time.h"
#include "obd.h"

namespace {

// Combien de régimes de suite avant une autre mesure.
constexpr int RPM_IN_A_ROW = 2;
constexpr int RPM_IN_A_ROW_WHEN_URGENT = 5;
constexpr int MAX_MISSES = 2;
constexpr uint8_t FAULT_COUNT_MASK = 0x7F;  // le bit du haut, c'est le voyant moteur

const Bytes ASK_RPM = {obd::CURRENT_DATA, obd::ENGINE_RPM};

// Ces questions disent ce que la voiture connaît : on les pose sans condition.
bool isListOfPids(uint8_t pid) { return pid % 0x20 == 0; }

}  // namespace

MeasureSchedule::MeasureSchedule() {
  using namespace obd;
  entries = {
      // Redemandée de temps en temps, pour un téléphone qui se connecte en route.
      {{CURRENT_DATA, SUPPORTED_01_TO_20}, 10000},
      {{CURRENT_DATA, SUPPORTED_21_TO_40}, 10000},
      {{CURRENT_DATA, SUPPORTED_41_TO_60}, 10000},
      {{CURRENT_DATA, 0x0D}, 250},                  // vitesse : l'appli en déduit le rapport engagé
      {{CURRENT_DATA, COOLANT_TEMPERATURE}, 5000},  // température d'eau
      {{CURRENT_DATA, FAULT_SUMMARY}, 10000},       // voyant moteur, nombre de défauts
      {{CURRENT_DATA, 0x11}, 700},                  // papillon
      {{CURRENT_DATA, 0x04}, 1000},                 // charge
      {{CURRENT_DATA, 0x0B}, 1500},                 // pression d'admission
      {{CURRENT_DATA, 0x10}, 1500},                 // débit d'air
      {{CURRENT_DATA, 0x0F}, 10000},                // température d'air
      {{CURRENT_DATA, 0x0E}, 5000},                 // avance à l'allumage
      {{CURRENT_DATA, 0x14}, 3000},                 // sonde à oxygène
      {{CURRENT_DATA, 0x06}, 5000},                 // correction d'essence immédiate
      {{CURRENT_DATA, 0x07}, 10000},                // correction d'essence apprise
      {{CURRENT_DATA, 0x2F}, 30000},                // niveau d'essence
      {{CURRENT_DATA, 0x42}, 5000},                 // tension du calculateur
      {{CURRENT_DATA, 0x5C}, 5000},                 // température d'huile
      {{STORED_FAULTS}, 30000},
      // Les conditions du premier défaut, que le calculateur a figées.
      {{DATA_AT_FAULT, ENGINE_RPM, 0x00}, 30000},
      {{DATA_AT_FAULT, 0x0D, 0x00}, 30000},
      {{DATA_AT_FAULT, COOLANT_TEMPERATURE, 0x00}, 30000},
      {{DATA_AT_FAULT, 0x04, 0x00}, 30000},
  };
}

Bytes MeasureSchedule::next(uint32_t nowMs, bool isRpmUrgent) {
  const int limit = isRpmUrgent ? RPM_IN_A_ROW_WHEN_URGENT : RPM_IN_A_ROW;
  Entry* entry = rpmInARow >= limit ? mostOverdue(nowMs) : nullptr;
  if (entry == nullptr) {
    rpmInARow++;
    return ASK_RPM;
  }
  rpmInARow = 0;
  entry->askedAtMs = nowMs;
  entry->wasAsked = true;
  return entry->question;
}

void MeasureSchedule::answered(const Bytes& question, const Bytes& reply) {
  for (Entry& entry : entries) {
    if (entry.question == question) {
      entry.misses = 0;
    }
  }
  if (question[0] != obd::CURRENT_DATA || reply.size() < 3) {
    return;
  }

  const uint8_t pid = question[1];
  if (pid == obd::FAULT_SUMMARY) {
    faultCount = reply[2] & FAULT_COUNT_MASK;
  }
  if (isListOfPids(pid)) {
    // Un bit par mesure, la première dans le bit de poids fort.
    for (size_t bit = 0; bit < (reply.size() - 2) * 8; bit++) {
      const bool isSet = (reply[2 + bit / 8] >> (7 - bit % 8)) & 1;
      const auto found = static_cast<uint8_t>(pid + 1 + bit);
      if (isSet && !isSupported(found)) {
        supportedPids.push_back(found);
      }
    }
  }
}

void MeasureSchedule::unanswered(const Bytes& question) {
  for (Entry& entry : entries) {
    if (entry.question == question) {
      entry.misses++;
    }
  }
}

void MeasureSchedule::startOver() {
  for (Entry& entry : entries) {
    entry.misses = 0;
    entry.wasAsked = false;
  }
  supportedPids.clear();
  faultCount = 0;
}

bool MeasureSchedule::isSupported(uint8_t pid) const {
  return std::find(supportedPids.begin(), supportedPids.end(), pid) != supportedPids.end();
}

bool MeasureSchedule::isWorthAsking(const Entry& entry) const {
  const bool isFirstList = entry.question[0] == obd::CURRENT_DATA && entry.question[1] == obd::SUPPORTED_01_TO_20;
  if (isFirstList) {
    return true;  // tout le reste en dépend : on insiste
  }
  if (entry.misses >= MAX_MISSES) {
    return false;
  }
  switch (entry.question[0]) {
    case obd::CURRENT_DATA:
      return isSupported(entry.question[1]);
    case obd::DATA_AT_FAULT:
      return faultCount > 0;
    default:
      // La liste des mesures d'abord : sans elle, on ne sait pas si la voiture veut bien parler d'autre chose.
      return !supportedPids.empty();
  }
}

MeasureSchedule::Entry* MeasureSchedule::mostOverdue(uint32_t nowMs) {
  Entry* chosen = nullptr;
  float longestDelay = 1;  // en nombre de périodes
  for (Entry& entry : entries) {
    if (!isWorthAsking(entry)) {
      continue;
    }
    if (!entry.wasAsked) {
      return &entry;
    }
    const float delay = static_cast<float>(elapsedMs(entry.askedAtMs, nowMs)) / static_cast<float>(entry.periodMs);
    if (delay >= longestDelay) {
      longestDelay = delay;
      chosen = &entry;
    }
  }
  return chosen;
}
