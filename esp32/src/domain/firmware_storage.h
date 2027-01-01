#pragma once

#include <cstddef>
#include <cstdint>

// L'endroit où s'écrit un nouveau programme, à côté de celui qui tourne.
class FirmwareStorage {
 public:
  virtual ~FirmwareStorage() = default;

  // Réserve la place. Faux si le programme est trop gros.
  virtual bool begin(uint32_t size) = 0;
  virtual bool write(const uint8_t* data, size_t length) = 0;
  // Contrôle le programme reçu et le choisit pour le prochain démarrage.
  // Faux s'il est incomplet ou abîmé : l'ancien reste alors en place.
  virtual bool finish() = 0;
  virtual void discard() = 0;
};
