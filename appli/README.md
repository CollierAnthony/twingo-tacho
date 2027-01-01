# L'appli

Affiche le régime envoyé par l'ESP32, règle ses voyants et lui envoie ses mises à jour.

Il faut Chrome sur Android et une page en HTTPS : c'est une exigence du navigateur pour
donner accès au Bluetooth. Dans Chrome, menu ⋮ puis *Ajouter à l'écran d'accueil* : elle
s'ouvre alors en plein écran, même sans réseau.

## Travailler dessus

    npm install
    npm run dev      # http://localhost:5173, Bluetooth accessible aussi dans Chrome sur PC
    npm test
    npm run build

En local, la liste des programmes est vide : c'est GitHub qui les compile.

## Organisation

- `src/domain` : le moteur, les programmes, les réglages, et les ports par lesquels arrivent les valeurs.
- `src/adapters` : l'ESP32 en Bluetooth, le catalogue en ligne, et une démo sans matériel.
- `src/application` : l'état de la connexion et celui de la mise à jour.
- `src/ui` : l'affichage.

Les seuils des voyants sont dans l'ESP32, pas ici : les LED et le téléphone montrent
toujours la même chose.
