#pragma once

#include <cstdint>
#include <mutex>
#include <string>

// Journal des octets échangés avec la voiture, relisible depuis le téléphone.
// Garde le début, donc le réveil du calculateur, et la fin.
// Écrit et lu par deux tâches différentes, d'où le verrou.
class ExchangeLog {
 public:
  void startWakeUp(uint32_t pulseMs);
  void startLine();
  void sent(uint8_t byte);
  void received(uint8_t byte);
  void nothingReceived();

  // Chacune tient dans 512 octets, la limite d'une lecture Bluetooth.
  std::string wakeUpExchanges() const;
  std::string latestExchanges() const;

 private:
  void add(const std::string& entry);

  mutable std::mutex mutex;
  std::string wakeUp;
  std::string latest;
};
