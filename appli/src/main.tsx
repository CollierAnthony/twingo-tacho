import '@fontsource-variable/gabarito';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Esp32TachometerSource } from './adapters/bluetooth/esp32TachometerSource';
import { DemoTachometerSource } from './adapters/demo/demoTachometerSource';
import { IndexedDbTripStore } from './adapters/storage/indexedDbTripStore';
import { PublishedProgramCatalogue } from './adapters/web/publishedProgramCatalogue';
import { shareTextFile } from './adapters/web/shareTextFile';
import { TWINGO_60 } from './domain/carProfile';
import { App } from './ui/App';
import './ui/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

// Créés une seule fois : un nouveau catalogue à chaque affichage relancerait sa lecture.
const programCatalogue = new PublishedProgramCatalogue('./programmes');
const tripStore = new IndexedDbTripStore();

createRoot(root).render(
  <StrictMode>
    <App
      profile={TWINGO_60}
      createCarSource={() => new Esp32TachometerSource()}
      createDemoSource={() => new DemoTachometerSource(TWINGO_60)}
      programCatalogue={programCatalogue}
      tripStore={tripStore}
      shareFile={shareTextFile}
    />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js');
}
