#include "kwp_frame.h"

namespace {

constexpr uint8_t FUNCTIONAL_ADDRESSING = 0xC0;
constexpr uint8_t LENGTH_MASK = 0x3F;
constexpr uint8_t ANY_ECU = 0x33;
constexpr uint8_t TESTER = 0xF1;

uint8_t checksumOf(const Bytes& bytes, size_t count) {
  uint8_t sum = 0;
  for (size_t i = 0; i < count; i++) {
    sum += bytes[i];
  }
  return sum;
}

}  // namespace

namespace kwp {

Bytes buildRequest(const Bytes& payload) {
  Bytes frame = {static_cast<uint8_t>(FUNCTIONAL_ADDRESSING | payload.size()), ANY_ECU, TESTER};
  frame.insert(frame.end(), payload.begin(), payload.end());
  frame.push_back(checksumOf(frame, frame.size()));
  return frame;
}

size_t expectedSize(uint8_t firstByte) {
  const size_t payloadSize = firstByte & LENGTH_MASK;
  const bool hasAddresses = (firstByte & 0x80) != 0;
  if (payloadSize == 0 || !hasAddresses) {
    return 0;
  }
  return HEADER_SIZE + payloadSize + CHECKSUM_SIZE;
}

Bytes extractPayload(const Bytes& frame) {
  if (frame.empty() || frame.size() != expectedSize(frame[0])) {
    return {};
  }
  const size_t checksumIndex = frame.size() - CHECKSUM_SIZE;
  if (frame[1] != TESTER || checksumOf(frame, checksumIndex) != frame[checksumIndex]) {
    return {};
  }
  return Bytes(frame.begin() + HEADER_SIZE, frame.begin() + checksumIndex);
}

}  // namespace kwp
