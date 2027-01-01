#pragma once

#include "kline_bus.h"
#include "kwp_frame.h"
#include "rpm_source.h"

// Demande le régime au calculateur par la ligne K.
// N'envoie que deux messages : « ouvre le dialogue » et « donne-moi le régime ».
class KLineRpmSource : public RpmSource {
 public:
  // Deux façons de réveiller un calculateur, selon les voitures.
  enum class WakeUp { Fast, Slow };

  KLineRpmSource(KLineBus& bus, WakeUp preferredWakeUp) : bus(bus), preferredWakeUp(preferredWakeUp) {}

  RpmReading read() override;

 private:

  bool connect();
  bool wakeUp(WakeUp method);
  bool wakeUpFast();
  bool wakeUpSlowly();

  Bytes exchange(const Bytes& payload);
  bool sendAndCheckEcho(uint8_t byte);
  Bytes receiveFrame();

  KLineBus& bus;
  bool isConnected = false;
  bool isWakeUpConfirmed = false;
  WakeUp preferredWakeUp;
  int missedReplies = 0;
};
