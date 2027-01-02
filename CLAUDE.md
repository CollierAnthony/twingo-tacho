# Compte-tours de la Twingo

Réponds en français. Anthony relit tout et veut comprendre : des modifications ciblées, avec le pourquoi.

## Règles du dépôt

- Jamais de commit direct sur `main` : une fusion dans `main` met en ligne l'appli et les programmes que l'ESP32 installera.
- `domain/` ne dépend d'aucune technique, ni côté ESP32 (pas d'Arduino), ni côté appli (pas de React ni de Web Bluetooth).
- Les messages Bluetooth existent en double. Changer un côté oblige à changer l'autre, et leurs tests :
  - `esp32/src/adapters/tachometer_frame.h` et `appli/src/adapters/bluetooth/tachometerFrame.ts`
  - `esp32/src/adapters/maintenance_messages.h`, `esp32/src/domain/firmware_update.h`, `esp32/src/domain/shift_settings.h` et `appli/src/adapters/bluetooth/maintenanceMessages.ts` (et les règles des voyants dans `appli/src/domain/shiftSettings.ts`)
  - les identifiants : `bluetooth_*.cpp` et `gattProfile.ts`
- Pas de nouvelle caractéristique Bluetooth sans nécessité : Android retient leur liste, et il faut alors couper le Bluetooth du téléphone pour voir la nouvelle. Une commande s'ajoute dans `maintenance_messages.h`, une information à la fin du texte de description.
- Une ancienne version de l'ESP32 reste en service tant qu'elle n'est pas mise à jour : l'appli doit toujours savoir lui envoyer un nouveau programme.
- Un programme sans Bluetooth (`interface`) n'a jamais de `custom_description` : installé sans fil, il couperait le chemin de la mise à jour suivante.
- Aucun octet venu du Bluetooth ne doit atteindre la voiture.

## Vérifier

    cd esp32 && g++ -std=c++17 -pthread -Isrc test/host_test.cpp src/domain/*.cpp -o /tmp/host_test && /tmp/host_test
    cd esp32 && pio run -e voiture -e table -e interface
    cd appli && npm ci && npm test && npm run build
