import type { Installation, ProgramUpdate } from '../application/useProgramUpdate';
import { type Program, type PublishedProgram, relationTo } from '../domain/program';
import type { InstallFailure, InstallStep } from '../domain/programInstaller';

export function ProgramPanel({ update }: { update: ProgramUpdate }) {
  return (
    <section>
      <h3 className="modal__section-title">Programme</h3>
      {update.installation.status === 'none' ? (
        <ProgramChoice update={update} />
      ) : (
        <InstallationProgress installation={update.installation} onCancel={update.cancel} onDismiss={update.dismiss} />
      )}
    </section>
  );
}

function ProgramChoice({ update: { installed, published, install } }: { update: ProgramUpdate }) {
  if (!installed) {
    return (
      <>
        <p>
          Ce programme date d’avant les mises à jour sans fil. Il faut envoyer le nouveau une dernière fois par le câble
          USB ; ensuite, tout passera par ici.
        </p>
        <p>
          Tu viens de le faire ? Android a gardé l’ancienne description de la carte : coupe et rallume le Bluetooth du
          téléphone, puis reconnecte-toi.
        </p>
      </>
    );
  }

  return (
    <>
      <p>
        En place : <strong>{installed.name}</strong>, version {installed.version}
      </p>
      {published ? (
        <ul className="programs">
          {published.map((program) => (
            <ProgramRow key={program.name} installed={installed} program={program} onInstall={install} />
          ))}
        </ul>
      ) : (
        <p>Impossible de lire la liste des programmes en ligne. Le téléphone a-t-il du réseau ?</p>
      )}
    </>
  );
}

interface ProgramRowProps {
  installed: Program;
  program: PublishedProgram;
  onInstall(program: PublishedProgram): Promise<void>;
}

function ProgramRow({ installed, program, onInstall }: ProgramRowProps) {
  const relation = relationTo(installed, program);

  return (
    <li className="programs__item">
      <div>
        <strong>{program.name}</strong>
        <p className="programs__description">{program.description}</p>
        {relation === 'newer-version' && <p className="programs__description">Nouvelle version : {program.version}</p>}
      </div>
      {relation === 'installed' ? (
        <span className="programs__state">En place</span>
      ) : (
        <button
          type="button"
          className={`button${relation === 'newer-version' ? '' : ' button--secondary'}`}
          aria-label={`${relation === 'newer-version' ? 'Mettre à jour' : 'Installer'} ${program.name}`}
          onClick={() => void onInstall(program)}
        >
          {relation === 'newer-version' ? 'Mettre à jour' : 'Installer'}
        </button>
      )}
    </li>
  );
}

interface InstallationProgressProps {
  installation: Exclude<Installation, { status: 'none' }>;
  onCancel(): void;
  onDismiss(): void;
}

function InstallationProgress({ installation, onCancel, onDismiss }: InstallationProgressProps) {
  switch (installation.status) {
    case 'downloading':
      return <p role="status">Téléchargement…</p>;
    case 'running':
      return <StepProgress step={installation.step} onCancel={onCancel} />;
    case 'done':
      return (
        <>
          <p role="status">C’est installé, et l’ESP32 tourne avec le nouveau programme.</p>
          <button type="button" className="button button--secondary" onClick={onDismiss}>
            Voir les programmes
          </button>
        </>
      );
    case 'failed':
      return (
        <>
          <p role="alert">{FAILURE_MESSAGES[installation.failure]}</p>
          <button type="button" className="button" onClick={onDismiss}>
            Réessayer
          </button>
        </>
      );
  }
}

function StepProgress({ step, onCancel }: { step: InstallStep; onCancel(): void }) {
  const cancelButton = (
    <button type="button" className="button button--secondary" onClick={onCancel}>
      Annuler
    </button>
  );

  switch (step.kind) {
    case 'waiting-for-button':
      return (
        <>
          <p role="status">
            <strong>Appuie sur le bouton BOOT de l’ESP32</strong>, dans les 30 secondes. Il est à côté de la prise USB,
            du côté de la broche 3V3.
          </p>
          {cancelButton}
        </>
      );
    case 'sending': {
      const percent = Math.round(step.progress * 100);
      return (
        <>
          <p role="status">Envoi : {percent} %. Garde le téléphone près de la carte.</p>
          <progress className="install-progress" value={percent} max={100} aria-label="Envoi du programme" />
          {cancelButton}
        </>
      );
    }
    case 'restarting':
      return <p role="status">L’ESP32 vérifie le programme et redémarre…</p>;
  }
}

const OLD_ONE_STAYS = 'L’ancien programme est toujours en place.';

const FAILURE_MESSAGES: Record<InstallFailure, string> = {
  cancelled: `Mise à jour annulée. ${OLD_ONE_STAYS}`,
  'download-failed': `Le programme n’a pas pu être téléchargé. Le téléphone a-t-il du réseau ? ${OLD_ONE_STAYS}`,
  'button-not-pressed': `Personne n’a appuyé sur BOOT à temps. ${OLD_ONE_STAYS}`,
  'too-large': `Le programme est trop gros pour la mémoire de l’ESP32. ${OLD_ONE_STAYS}`,
  interrupted: `La liaison a été coupée pendant l’envoi. ${OLD_ONE_STAYS}`,
  stalled: `L’ESP32 a abandonné : il dit n’avoir plus rien reçu pendant 15 secondes. ${OLD_ONE_STAYS}`,
  'write-failed': `L’ESP32 n’a pas réussi à écrire le programme. ${OLD_ONE_STAYS}`,
  'invalid-program': `Le programme est arrivé abîmé, l’ESP32 l’a refusé. ${OLD_ONE_STAYS}`,
  'not-reconnected': 'L’ESP32 ne répond plus depuis son redémarrage. Coupe son alimentation, rebranche-le, puis reconnecte-toi.',
  'rolled-back': 'L’ESP32 a redémarré, mais avec l’ancien programme : le nouveau n’a pas fonctionné.',
};
