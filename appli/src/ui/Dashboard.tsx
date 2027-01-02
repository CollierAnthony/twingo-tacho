import { useState } from 'react';
import { useProgramUpdate } from '../application/useProgramUpdate';
import { useShiftSettings } from '../application/useShiftSettings';
import { useTachometer } from '../application/useTachometer';
import { useWakeLock } from '../application/useWakeLock';
import { type Engine, scaleMaxRpm } from '../domain/engine';
import type { ProgramCatalogue } from '../domain/programInstaller';
import type { ExchangeLog, TachometerSource } from '../domain/tachometerSource';
import { ExchangeLogDialog } from './ExchangeLogDialog';
import { LcdTachometer } from './LcdTachometer';
import { SettingsDialog } from './SettingsDialog';
import { ShiftLight } from './ShiftLight';
import { statusMessage } from './statusMessage';

interface Props {
  engine: Engine;
  createCarSource(): TachometerSource;
  createDemoSource(): TachometerSource;
  programCatalogue: ProgramCatalogue;
}

const UNREADABLE_LOG: ExchangeLog = { wakeUp: 'Journal illisible : la liaison est coupée.', latest: '' };

export function Dashboard({ engine, createCarSource, createDemoSource, programCatalogue }: Props) {
  const { tachometer, board, start, stop, readExchangeLog } = useTachometer();
  const programUpdate = useProgramUpdate(board?.programInstaller ?? null, programCatalogue);
  const shiftSettings = useShiftSettings(board?.shiftSettings ?? null, programUpdate.installed);
  const [openLog, setOpenLog] = useState<ExchangeLog | null>(null);
  const [areSettingsOpen, setAreSettingsOpen] = useState(false);

  const isStopped = tachometer.status === 'idle' || tachometer.status === 'failed';
  useWakeLock(!isStopped);

  const reading = tachometer.status === 'running' ? tachometer.reading : null;
  const rpm = reading?.kind === 'rpm' ? reading.rpm : null;
  const litLamps = reading?.kind === 'rpm' ? reading.litLamps : 0;
  const mustShift = litLamps >= engine.lampColors.length;
  const maxRpm = scaleMaxRpm(shiftSettings.current?.shiftRpm ?? engine.shiftRpm);

  const connectTo = (source: TachometerSource) => {
    setAreSettingsOpen(false);
    void start(source);
  };
  const showLog = async () => setOpenLog(await readExchangeLog().catch(() => UNREADABLE_LOG));

  return (
    <main className={`dashboard${mustShift ? ' dashboard--must-shift' : ''}`}>
      <ShiftLight lampColors={engine.lampColors} litLamps={litLamps} />
      <LcdTachometer maxRpm={maxRpm} rpm={rpm} />
      <div className="dashboard__controls">
        <p className="dashboard__status" role="status">
          {statusMessage(tachometer, engine, shiftSettings.current?.profile)}
        </p>
        {isStopped ? (
          <>
            <button type="button" className="button" onClick={() => connectTo(createCarSource())}>
              Connecter
            </button>
            <button type="button" className="button button--secondary" onClick={() => connectTo(createDemoSource())}>
              Démo
            </button>
          </>
        ) : (
          <>
            {programUpdate.installed !== undefined && (
              <button
                type="button"
                className={`button${programUpdate.available ? '' : ' button--secondary'}`}
                onClick={() => setAreSettingsOpen(true)}
              >
                {programUpdate.available ? 'Mise à jour' : 'Réglages'}
              </button>
            )}
            {tachometer.status === 'running' && (
              <button type="button" className="button button--secondary" onClick={() => void showLog()}>
                Journal
              </button>
            )}
            <button type="button" className="button button--secondary" onClick={stop}>
              Arrêter
            </button>
          </>
        )}
      </div>
      {areSettingsOpen && board && (
        <SettingsDialog
          shiftSettings={shiftSettings}
          update={programUpdate}
          onClose={() => setAreSettingsOpen(false)}
        />
      )}
      {openLog && <ExchangeLogDialog log={openLog} onClose={() => setOpenLog(null)} />}
    </main>
  );
}
