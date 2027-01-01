#include "ota_firmware_storage.h"

#include <Update.h>
#include <esp_ota_ops.h>

// Sans cette fonction, la bibliothèque valide le nouveau programme dès son
// démarrage, sans attendre de savoir s'il fonctionne.
extern "C" bool verifyRollbackLater() { return true; }

bool OtaFirmwareStorage::begin(uint32_t size) { return Update.begin(size, U_FLASH); }

bool OtaFirmwareStorage::write(const uint8_t* data, size_t length) {
  return Update.write(const_cast<uint8_t*>(data), length) == length;
}

bool OtaFirmwareStorage::finish() { return Update.end(); }

void OtaFirmwareStorage::discard() { Update.abort(); }

void keepRunningProgram() { esp_ota_mark_app_valid_cancel_rollback(); }
