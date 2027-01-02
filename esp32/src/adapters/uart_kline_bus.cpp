#include "uart_kline_bus.h"

namespace {

constexpr uint32_t KLINE_BAUD = 10400;

// Attente précise qui laisse quand même tourner les LED et le Bluetooth :
// on dort presque jusqu'au bout, puis on surveille l'horloge.
void waitExactly(uint32_t durationMs) {
  constexpr uint32_t WATCHED_MS = 2;
  const uint32_t startedAt = micros();
  if (durationMs > WATCHED_MS) {
    delay(durationMs - WATCHED_MS);
  }
  while (micros() - startedAt < durationMs * 1000) {
  }
}

}  // namespace

void UartKLineBus::begin(KLineStage stage) {
  isStageInverting = stage == KLineStage::TwoTransistors;
  // En mode inversé, la bibliothèque ajoute une pull-down interne sur l'entrée.
  // Elle tirerait contre notre résistance de 10 kΩ vers 3,3 V : on la coupe.
  // Le L9637D a déjà la sienne, vers 3,3 V aussi.
  Serial2.enableRxInternalPull(false);
  Serial2.begin(KLINE_BAUD, SERIAL_8N1, rxPin, txPin, isStageInverting);
}

void UartKLineBus::holdLow(uint32_t durationMs) {
  if (!isWakingUp) {
    isWakingUp = true;
    log.startWakeUp(durationMs);
  }
  // La sortie est au repos. Changer son inversion la fait basculer, et l'étage
  // tire le fil K à 0 V.
  Serial2.setTxInvert(!isStageInverting);
  waitExactly(durationMs);
  Serial2.setTxInvert(isStageInverting);
}

void UartKLineBus::stayIdle(uint32_t durationMs) { waitExactly(durationMs); }

void UartKLineBus::send(uint8_t byte) {
  Serial2.write(byte);
  Serial2.flush();
  log.sent(byte);
}

int UartKLineBus::receive(uint32_t timeoutMs) {
  isWakingUp = false;
  const uint32_t startedAt = millis();
  while (Serial2.available() == 0) {
    if (millis() - startedAt > timeoutMs) {
      log.nothingReceived();
      return NOTHING_RECEIVED;
    }
    delay(1);
  }
  const int byte = Serial2.read();
  log.received(static_cast<uint8_t>(byte));
  return byte;
}

void UartKLineBus::discardReceived() {
  while (Serial2.available() > 0) {
    Serial2.read();
  }
  log.startLine();
}
