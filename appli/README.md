# L'appli

Affiche ce que la voiture dit à l'ESP32, règle ses voyants et lui envoie ses mises à jour.

- **Route** : vitesse, rapport engagé, température d'eau, consommation estimée.
- **Sport** : régime, rapport, signal pour passer la vitesse.
- **Diagnostic** : codes défaut expliqués, et toutes les mesures que la voiture donne.
- **Réglages** : voyants, programme de l'ESP32, trajets enregistrés.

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

- `src/domain` : la voiture, ses mesures, ses défauts, les réglages, et les ports par lesquels tout arrive.
- `src/adapters` : l'ESP32 en Bluetooth, la traduction des réponses OBD, les trajets dans la
  mémoire du téléphone, le catalogue en ligne, et une démo sans matériel.
- `src/application` : l'état de la connexion, celui de la mise à jour, et l'enregistrement des trajets.
- `src/ui` : l'affichage, un fichier par écran dans `screens`.

Tout ce qui est propre à la Twingo est dans `src/domain/carProfile.ts`. Une mesure que la voiture
ne donne pas disparaît des écrans : rien d'autre ne change pour une autre voiture.

C'est l'ESP32 qui allume les voyants et qui fait passer la vitesse plus tôt à froid. L'appli
connaît les mêmes règles (`shiftSettings.ts`), mais seulement pour dessiner l'échelle.

## Un trajet enregistré

L'enregistrement commence quand le moteur tourne, et s'arrête avec l'appli ou après deux minutes
de silence. Le fichier garde les réponses brutes, pas leur traduction : si un calcul est faux, on
le corrige et on relit le même trajet.

    # twingo-tacho trajet 1
    # 2027-01-02T13:10:48.624Z
    # ms;réponse du calculateur
    0;41 0C 1C 20
    62;41 0D 24

Les vingt derniers restent dans le téléphone. Ils ne contiennent pas de position, mais l'heure et la
vitesse : à savoir avant d'en envoyer un.
