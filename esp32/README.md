# Le programme de l'ESP32

L'ESP32 lit le régime, les autres mesures et les défauts dans la voiture, et les envoie en Bluetooth Low Energy à l'appli. Il allume aussi les LED, si elles sont branchées.

    calculateur  -->  ligne K  --2 transistors-->  ESP32  --Bluetooth LE-->  téléphone

## Les programmes

Sans fil, depuis l'appli : bouton « Mise à jour » ou « Réglages ».

Par l'USB, dans VS Code : ouvrir le dossier `esp32`, choisir l'environnement en bas de la
fenêtre, puis Upload. La version affichée est alors « locale ».

| Environnement | Rôle |
|---|---|
| `voiture` | le vrai régime et les mesures, dans la voiture |
| `table` | sans voiture, régime réglé par un potentiomètre sur D34 |
| `interface` | vérifie l'étage à deux transistors, avec la pile 9 V. Par l'USB seulement |

## Ce que disent les LED

- Au démarrage, elles s'allument une par une : c'est un test des branchements.
- La première verte bat lentement : le calculateur ne répond pas encore.
- Tout éteint : moteur entendu, sous le premier seuil.
- Tout clignote : passe la vitesse.

Leurs seuils se règlent dans l'appli, bouton « Réglages » (`shift_settings.h`) :

| Réglage | Seuils |
|---|---|
| Route | le dernier au régime choisi, de 3000 à 9000 tr/min (5000 au départ, la Twingo coupe à 5500). Les autres s'en déduisent, à partir de 73 % |
| Ménager le moteur froid | le signal passe à 3500 tant que l'eau est sous 60 °C. Activé au départ |
| Test à l'arrêt | 1200 à 3200 tr/min, quelle que soit la voiture |

L'ESP32 retient ces choix, même après une coupure de courant ou une mise à jour.

## Ce qui est demandé à la voiture

Le calculateur ne répond qu'à une question à la fois. `measure_schedule.cpp` choisit la suivante :

- il demande d'abord à la voiture la liste des mesures qu'elle connaît, et ne pose que ces questions ;
- il lit le régime deux fois sur trois, et cinq fois sur six dès que les voyants commencent ;
- il répartit le reste selon ce qui bouge vite : la vitesse plus d'une fois par seconde,
  l'eau toutes les 5 s, les défauts toutes les 30 s ;
- il abandonne une question restée deux fois sans réponse.

La norme impose 55 ms d'attente avant chaque question et 5 ms entre les octets, soit environ
8 réponses par seconde. Beaucoup de calculateurs suivent plus vite : `request_pacing.h` raccourcit ces
pauses par paliers, et revient au palier d'avant dès qu'une réponse manque.

Ce sont uniquement des lectures : rien n'est écrit ni effacé dans le calculateur.

## Ce qui passe en Bluetooth

Service `b7e10001-3c5d-4f6a-9e21-54574e474f31`, trois appareils connectés au maximum.

| Caractéristique | Contenu |
|---|---|
| `b7e10002-…` | régime et voyants, puis la dernière réponse de la voiture, brute et datée (`tachometer_frame.h`) |
| `b7e10003-…` | journal du réveil du calculateur |
| `b7e10004-…` | derniers octets échangés avec la voiture |

Ce service est en lecture seule.

Dans le journal, `>` est un octet envoyé, `<` un octet reçu, `(rien)` une attente sans réponse.
Chaque octet envoyé doit revenir aussitôt : `>C1 <C1`. Sinon, c'est l'étage qu'il faut revoir.

## L'entretien sans fil

Service `b7e20001-…` : c'est le seul où un téléphone peut écrire.

| Caractéristique | Contenu |
|---|---|
| `b7e20002-…` | nom du programme, version, type de voyants, régime où passer la vitesse, protection à froid, un par ligne |
| `b7e20003-…` | commandes, et avancement de la mise à jour (`maintenance_messages.h`) |
| `b7e20004-…` | le nouveau programme, morceau par morceau |

Le réglage des voyants est libre, car sans danger. Pour installer un programme :

- **Il faut appuyer sur BOOT** dans les 30 secondes. Sans quelqu'un à côté de la carte, rien ne s'écrit.
- Seul le téléphone qui a fait la demande peut envoyer la suite.
- Le nouveau programme s'écrit à côté de l'ancien, qui reste intact jusqu'à la vérification finale.
- Après le redémarrage, il est à l'essai jusqu'à ce qu'un téléphone lise sa version. S'il plante
  avant, l'ESP32 reprend l'ancien.
- La voiture n'est plus interrogée pendant l'écriture.

Rien de ce qui vient du Bluetooth n'atteint la voiture.

## Câblage de l'étage

Voir `cablage.png`. Moitié gauche d'une plaque de 400 points.

| Pièce | De | À |
|---|---|---|
| Diode (anneau côté b5) | b1 | b5 |
| 1 kΩ | c5 | c12 |
| 1 kΩ | d7 | d11 |
| 10 kΩ | a11 | colonne − |
| Q1, PN2222, face plate à gauche | b10 (E), b11 (B), b12 (C) | |
| Fil | a10 | colonne − |
| Fil | e12 | e19 |
| 100 Ω | b19 | b23 |
| 10 kΩ | d19 | d26 |
| Q2, PN2222, face plate à gauche | b25 (E), b26 (B), b27 (C) | |
| Fil | a25 | colonne − |
| 1 kΩ | c26 | c30 |
| 1 kΩ | a30 | colonne − |
| 10 kΩ | a27 | colonne + |

Vers l'extérieur : `3V3` sur la colonne +, `GND` sur la colonne −, `TX2` en e7,
`RX2` en e27, OBD 5 sur la colonne −, OBD 7 en e23, OBD 15 en c23. En e1 : le + de la pile 9 V sur table
(son − sur la colonne −), ou la broche 16 de la prise OBD dans la voiture, jamais les deux.

La broche 16 est en 12 V permanent : brancher d'abord le fil côté plaque, et le retirer d'abord
côté prise. Pour un montage à demeure, ajouter un fusible.

**La colonne + est à 3,3 V : jamais la pile ni la voiture dessus.**

La broche 15 (ligne L) est indispensable sur cette Twingo : sans elle, le calculateur ne se réveille pas.

## Câblage des LED

Voir `cablage-leds.png`, sur une deuxième plaque. Six fois le même motif :

| LED | Patte longue | Patte courte | 220 Ω | Fil vers l'ESP32 |
|---|---|---|---|---|
| verte 1 | c2 | c3 | a3 vers − | e2 vers D32 |
| verte 2 | c6 | c7 | a7 vers − | e6 vers D33 |
| verte 3 | c10 | c11 | a11 vers − | e10 vers D25 |
| jaune 1 | c14 | c15 | a15 vers − | e14 vers D26 |
| jaune 2 | c18 | c19 | a19 vers − | e18 vers D27 |
| rouge | c22 | c23 | a23 vers − | e22 vers D14 |

Un fil relie les colonnes − des deux plaques.

## Organisation du code

- `src/domain` : le protocole de la voiture, la règle des voyants et celles de la mise à jour. Aucune dépendance à Arduino.
- `src/adapters` : le potentiomètre, le port série, les LED, le Bluetooth et la mémoire, propres à l'ESP32.
- `src/main.cpp` : choisit les pièces et les broches.
- `test/host_test.cpp` : un faux calculateur, pour tester sur PC (commande en haut du fichier).
- `scripts/export_programs.py` : prépare le catalogue que lit l'appli.

La plateforme est figée dans `platformio.ini` : la bibliothèque change beaucoup en version 4.
