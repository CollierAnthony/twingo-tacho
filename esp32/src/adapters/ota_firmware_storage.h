#pragma once

#include "../domain/firmware_storage.h"

// La mémoire de l'ESP32 a deux emplacements : le programme actif, et l'autre.
// On écrit toujours dans l'autre. Tant que tout n'est pas vérifié, l'actif ne change pas.
class OtaFirmwareStorage : public FirmwareStorage {
 public:
  bool begin(uint32_t size) override;
  bool write(const uint8_t* data, size_t length) override;
  bool finish() override;
  void discard() override;
};

// Un programme tout neuf est à l'essai : s'il redémarre avant cet appel, l'ESP32
// reprend le précédent. On l'appelle quand un téléphone a réussi à lire la version,
// car c'est la preuve qu'une prochaine mise à jour reste possible.
void keepRunningProgram();
