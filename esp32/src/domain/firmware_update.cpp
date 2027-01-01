#include "firmware_update.h"

#include "elapsed_time.h"

void FirmwareUpdate::request(Requester from, uint32_t size, uint32_t nowMs) {
  const std::lock_guard<std::mutex> lock(mutex);
  if (current.phase == UpdatePhase::Installed) {
    return;  // le redémarrage est imminent
  }
  if (isInProgress()) {
    if (from != requester) {
      return;
    }
    storage.discard();  // le même téléphone recommence
  }

  requester = from;
  expectedBytes = size;
  receivedBytes = 0;
  lastEventAtMs = nowMs;
  if (!storage.begin(size)) {
    fail(UpdateFailure::TooLarge);
    return;
  }
  moveTo(UpdatePhase::WaitingForButton);
}

void FirmwareUpdate::pressButton(uint32_t nowMs) {
  const std::lock_guard<std::mutex> lock(mutex);
  if (current.phase != UpdatePhase::WaitingForButton) {
    return;
  }
  lastEventAtMs = nowMs;
  moveTo(UpdatePhase::Receiving);
}

void FirmwareUpdate::receive(Requester from, const uint8_t* data, size_t length, uint32_t nowMs) {
  const std::lock_guard<std::mutex> lock(mutex);
  if (current.phase != UpdatePhase::Receiving || from != requester) {
    return;
  }

  lastEventAtMs = nowMs;
  const bool overflows = length > expectedBytes - receivedBytes;
  if (overflows || !storage.write(data, length)) {
    fail(overflows ? UpdateFailure::InvalidProgram : UpdateFailure::WriteFailed);
    return;
  }

  receivedBytes += length;
  if (receivedBytes < expectedBytes) {
    return;
  }
  if (storage.finish()) {
    moveTo(UpdatePhase::Installed);
  } else {
    fail(UpdateFailure::InvalidProgram);
  }
}

void FirmwareUpdate::cancel(Requester from) {
  const std::lock_guard<std::mutex> lock(mutex);
  if (!isInProgress() || from != requester) {
    return;
  }
  storage.discard();
  moveTo(UpdatePhase::Idle);
}

void FirmwareUpdate::watchDeadlines(uint32_t nowMs) {
  const std::lock_guard<std::mutex> lock(mutex);
  const uint32_t waitedMs = elapsedMs(lastEventAtMs, nowMs);
  if (current.phase == UpdatePhase::WaitingForButton && waitedMs > BUTTON_TIMEOUT_MS) {
    fail(UpdateFailure::ButtonNotPressed);
  }
  if (current.phase == UpdatePhase::Receiving && waitedMs > SILENCE_TIMEOUT_MS) {
    fail(UpdateFailure::TransferInterrupted);
  }
}

UpdateStatus FirmwareUpdate::status() const {
  const std::lock_guard<std::mutex> lock(mutex);
  return current;
}

bool FirmwareUpdate::isWriting() const {
  const std::lock_guard<std::mutex> lock(mutex);
  return current.phase == UpdatePhase::Receiving || current.phase == UpdatePhase::Installed;
}

bool FirmwareUpdate::isInProgress() const {
  return current.phase == UpdatePhase::WaitingForButton || current.phase == UpdatePhase::Receiving;
}

void FirmwareUpdate::moveTo(UpdatePhase phase, UpdateFailure failure) {
  current.phase = phase;
  current.failure = failure;
  current.revision++;
}

void FirmwareUpdate::fail(UpdateFailure failure) {
  storage.discard();
  moveTo(UpdatePhase::Failed, failure);
}
