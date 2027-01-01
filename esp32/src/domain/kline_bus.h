#pragma once

#include <cstdint>

// Ce que le protocole attend du fil K : un seul fil, où l'on parle et écoute
// chacun son tour. Au repos il est en haut (12 V).
class KLineBus {
 public:
  static constexpr int NOTHING_RECEIVED = -1;

  virtual ~KLineBus() = default;

  virtual void holdLow(uint32_t durationMs) = 0;
  virtual void stayIdle(uint32_t durationMs) = 0;

  virtual void send(uint8_t byte) = 0;
  // Renvoie l'octet reçu, ou NOTHING_RECEIVED une fois le délai écoulé.
  virtual int receive(uint32_t timeoutMs) = 0;
  virtual void discardReceived() = 0;
};
