#pragma once

#include <cstddef>
#include <cstdint>
#include <mutex>

#include "firmware_storage.h"

// Les valeurs voyagent jusqu'au téléphone : ne pas les renuméroter.
enum class UpdatePhase : uint8_t {
  Idle = 0,
  WaitingForButton = 1,
  Receiving = 2,
  Installed = 3,  // prêt à redémarrer
  Failed = 4,
};

enum class UpdateFailure : uint8_t {
  None = 0,
  ButtonNotPressed = 1,
  TooLarge = 2,
  TransferInterrupted = 3,
  WriteFailed = 4,
  InvalidProgram = 5,
};

struct UpdateStatus {
  UpdatePhase phase = UpdatePhase::Idle;
  UpdateFailure failure = UpdateFailure::None;
  uint32_t revision = 0;  // change à chaque étape, même si on repasse par la même
};

// Remplace le programme de l'ESP32, à deux conditions :
//   1. quelqu'un appuie sur le bouton de la carte, donc se trouve à côté ;
//   2. le programme reçu est complet et intact.
// Seul l'appareil qui a fait la demande peut envoyer la suite.
//
// Le Bluetooth et la boucle principale l'appellent en parallèle, d'où le verrou.
class FirmwareUpdate {
 public:
  using Requester = uint16_t;

  static constexpr uint32_t BUTTON_TIMEOUT_MS = 30000;
  static constexpr uint32_t SILENCE_TIMEOUT_MS = 15000;

  explicit FirmwareUpdate(FirmwareStorage& storage) : storage(storage) {}

  void request(Requester from, uint32_t size, uint32_t nowMs);
  void receive(Requester from, const uint8_t* data, size_t length, uint32_t nowMs);
  void cancel(Requester from);

  void pressButton(uint32_t nowMs);
  void watchDeadlines(uint32_t nowMs);

  UpdateStatus status() const;
  // Vrai pendant l'écriture : on cesse alors d'interroger la voiture.
  bool isWriting() const;

 private:
  bool isInProgress() const;
  void moveTo(UpdatePhase phase, UpdateFailure failure = UpdateFailure::None);
  void fail(UpdateFailure failure);

  FirmwareStorage& storage;
  mutable std::mutex mutex;
  UpdateStatus current;
  Requester requester = 0;
  uint32_t expectedBytes = 0;
  uint32_t receivedBytes = 0;
  uint32_t lastEventAtMs = 0;
};
