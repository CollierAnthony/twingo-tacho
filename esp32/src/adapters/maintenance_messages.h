#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>

#include "../domain/firmware_update.h"
#include "../domain/shift_settings.h"

// Messages d'entretien. L'appli les écrit et les lit dans maintenanceMessages.ts :
// les deux changent ensemble.
//
//   téléphone → ESP32   01 + taille : installer un programme (4 octets, poids faible d'abord)
//                       02          : abandonner l'installation
//                       03 + profil : voyants pour la route, ou pour un test à l'arrêt (shift_settings.h)
//                       04 + régime : régime où passer la vitesse (2 octets, poids faible d'abord)
//                       05 + 0 ou 1  : faire passer la vitesse plus tôt tant que le moteur est froid
//   ESP32 → téléphone   étape de l'installation, puis raison de l'échec (firmware_update.h)
//
// Une nouvelle commande s'ajoute ici, sur la même caractéristique Bluetooth. En créer une
// autre obligerait à couper le Bluetooth du téléphone : Android retient leur liste.

struct MaintenanceCommand {
  enum class Kind { RequestUpdate, CancelUpdate, ChooseShiftProfile, ChooseShiftRpm, ChooseColdProtection } kind;
  uint32_t programSize = 0;
  ShiftProfile shiftProfile = ShiftProfile::Road;
  uint16_t shiftRpm = DEFAULT_SHIFT_RPM;
  bool protectsColdEngine = true;
};

inline std::optional<MaintenanceCommand> decodeMaintenanceCommand(const uint8_t* data, size_t length) {
  constexpr uint8_t REQUEST_UPDATE = 1;
  constexpr uint8_t CANCEL_UPDATE = 2;
  constexpr uint8_t CHOOSE_SHIFT_PROFILE = 3;
  constexpr uint8_t CHOOSE_SHIFT_RPM = 4;
  constexpr uint8_t CHOOSE_COLD_PROTECTION = 5;
  using Kind = MaintenanceCommand::Kind;

  if (length == 5 && data[0] == REQUEST_UPDATE) {
    uint32_t size = 0;
    for (int i = 0; i < 4; i++) {
      size |= static_cast<uint32_t>(data[1 + i]) << (8 * i);
    }
    return MaintenanceCommand{Kind::RequestUpdate, size};
  }
  if (length == 1 && data[0] == CANCEL_UPDATE) {
    return MaintenanceCommand{Kind::CancelUpdate};
  }
  if (length == 2 && data[0] == CHOOSE_SHIFT_PROFILE) {
    if (const auto profile = shiftProfileFrom(data[1])) {
      return MaintenanceCommand{Kind::ChooseShiftProfile, 0, *profile};
    }
  }
  if (length == 3 && data[0] == CHOOSE_SHIFT_RPM) {
    if (const auto rpm = shiftRpmFrom(static_cast<uint16_t>(data[1] | data[2] << 8))) {
      return MaintenanceCommand{Kind::ChooseShiftRpm, 0, ShiftProfile::Road, *rpm};
    }
  }
  if (length == 2 && data[0] == CHOOSE_COLD_PROTECTION && data[1] <= 1) {
    return MaintenanceCommand{Kind::ChooseColdProtection, 0, ShiftProfile::Road, DEFAULT_SHIFT_RPM, data[1] == 1};
  }
  return std::nullopt;
}

inline std::array<uint8_t, 2> encodeUpdateStatus(const UpdateStatus& status) {
  return {static_cast<uint8_t>(status.phase), static_cast<uint8_t>(status.failure)};
}

// Une information par ligne. On peut en ajouter à la fin : une ancienne appli les ignore.
inline std::string describeDevice(const std::string& programName, const std::string& programVersion,
                                  const ShiftSettings& settings) {
  return programName + "\n" + programVersion + "\n" + std::to_string(static_cast<int>(settings.profile)) + "\n" +
         std::to_string(settings.shiftRpm) + "\n" + (settings.protectsColdEngine ? "1" : "0");
}
