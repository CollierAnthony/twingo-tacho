#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>

#include "../domain/firmware_update.h"

// Messages de mise à jour. L'appli les écrit et les lit dans updateMessages.ts :
// les deux changent ensemble.
//
//   téléphone → ESP32   01 + taille du programme (4 octets, poids faible d'abord)
//                       02 : on abandonne
//   ESP32 → téléphone   étape, puis raison de l'échec (firmware_update.h)

struct UpdateCommand {
  enum class Kind { Request, Cancel } kind;
  uint32_t size = 0;
};

inline std::optional<UpdateCommand> decodeUpdateCommand(const uint8_t* data, size_t length) {
  constexpr uint8_t REQUEST = 1;
  constexpr uint8_t CANCEL = 2;

  if (length == 5 && data[0] == REQUEST) {
    uint32_t size = 0;
    for (int i = 0; i < 4; i++) {
      size |= static_cast<uint32_t>(data[1 + i]) << (8 * i);
    }
    return UpdateCommand{UpdateCommand::Kind::Request, size};
  }
  if (length == 1 && data[0] == CANCEL) {
    return UpdateCommand{UpdateCommand::Kind::Cancel};
  }
  return std::nullopt;
}

inline std::array<uint8_t, 2> encodeUpdateStatus(const UpdateStatus& status) {
  return {static_cast<uint8_t>(status.phase), static_cast<uint8_t>(status.failure)};
}
