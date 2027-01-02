# Compte-tours de la Twingo

L'ESP32 lit le régime et les autres mesures sur la prise OBD, et les envoie en Bluetooth au téléphone,
qui les affiche et enregistre les trajets.

    calculateur  -->  esp32/  --Bluetooth-->  appli/

- [`esp32/`](esp32) : le programme de la carte, et le câblage.
- [`appli/`](appli) : l'appli, à ouvrir dans Chrome sur Android.

Les deux partagent le format des messages Bluetooth : une modification de l'un va
souvent avec une modification de l'autre, dans le même commit.

## Du code à la voiture

1. Une branche, puis une demande de fusion : GitHub teste et compile tout.
2. Fusion dans `main` : GitHub met en ligne l'appli et les programmes de l'ESP32.
3. Dans l'appli, « Mise à jour », puis un appui sur le bouton BOOT de la carte.

Réglage à faire une seule fois sur GitHub : *Settings*, *Pages*, *Source* : **GitHub Actions**.

## Quand le câble USB reste nécessaire

- La toute première fois, pour installer un programme qui sait se mettre à jour.
- Si on change `board_build.partitions` dans `platformio.ini`.
- Si l'ESP32 ne répond plus du tout en Bluetooth.
