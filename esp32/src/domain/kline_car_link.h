#pragma once

#include "car_link.h"
#include "kline_bus.h"
#include "request_pacing.h"

// Parle au calculateur par la ligne K : le réveille, pose la question, lit la réponse.
class KLineCarLink : public CarLink {
 public:
  // Deux façons de réveiller un calculateur, selon les voitures.
  enum class WakeUp { Fast, Slow };

  KLineCarLink(KLineBus& bus, WakeUp preferredWakeUp) : bus(bus), preferredWakeUp(preferredWakeUp) {}

  CarAnswer ask(const Bytes& question) override;

 private:
  bool connect();
  bool wakeUp(WakeUp method);
  bool wakeUpFast();
  bool wakeUpSlowly();

  bool send(const Bytes& payload, uint32_t pauseBetweenBytesMs);
  bool sendAndCheckEcho(uint8_t byte);
  Bytes receiveReply(uint32_t firstByteTimeoutMs);

  KLineBus& bus;
  RequestPacing pacing;
  bool isConnected = false;
  bool isWakeUpConfirmed = false;
  WakeUp preferredWakeUp;
  int missedReplies = 0;
};
