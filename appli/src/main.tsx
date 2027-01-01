import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Esp32TachometerSource } from './adapters/bluetooth/esp32TachometerSource';
import { DemoTachometerSource } from './adapters/demo/demoTachometerSource';
import { PublishedProgramCatalogue } from './adapters/web/publishedProgramCatalogue';
import { TWINGO_60 } from './domain/engine';
import { Dashboard } from './ui/Dashboard';
import './ui/styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

// Créé une seule fois : un nouveau catalogue à chaque affichage relancerait sa lecture.
const programCatalogue = new PublishedProgramCatalogue('./programmes');

createRoot(root).render(
  <StrictMode>
    <Dashboard
      engine={TWINGO_60}
      createCarSource={() => new Esp32TachometerSource()}
      createDemoSource={() => new DemoTachometerSource()}
      programCatalogue={programCatalogue}
    />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js');
}
