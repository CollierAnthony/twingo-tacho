#pragma once

#include <cstdint>

#include "kwp_frame.h"

// Les quelques codes de la norme OBD dont le programme a besoin.
// Tout le reste part brut au téléphone, qui sait le traduire (obdReplies.ts).
namespace obd {

constexpr uint8_t CURRENT_DATA = 0x01;
constexpr uint8_t DATA_AT_FAULT = 0x02;
constexpr uint8_t STORED_FAULTS = 0x03;

constexpr uint8_t SUPPORTED_01_TO_20 = 0x00;
constexpr uint8_t FAULT_SUMMARY = 0x01;
constexpr uint8_t COOLANT_TEMPERATURE = 0x05;
constexpr uint8_t ENGINE_RPM = 0x0C;
constexpr uint8_t SUPPORTED_21_TO_40 = 0x20;
constexpr uint8_t SUPPORTED_41_TO_60 = 0x40;

constexpr uint8_t REPLY_OFFSET = 0x40;  // `01` répond `41`

inline bool answers(const Bytes& reply, const Bytes& question) {
  if (reply.empty() || reply[0] != question[0] + REPLY_OFFSET) {
    return false;
  }
  return question.size() == 1 || (reply.size() > 1 && reply[1] == question[1]);
}

}  // namespace obd
