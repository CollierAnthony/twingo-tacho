import { useState } from 'react';
import { useProgramUpdate } from '../application/useProgramUpdate';
import { useShiftSettings } from '../application/useShiftSettings';
import { useTachometer } from '../application/useTachometer';
import { type ShareFile, useTripRecording } from '../application/useTripRecording';
import { useWakeLock } from '../application/useWakeLock';
import { type CarProfile, scaleMaxRpm } from '../domain/carProfile';
import type { ProgramCatalogue } from '../domain/programInstaller';
import { lampThresholds, type ShiftSettings, WARM_ENGINE_CELSIUS } from '../domain/shiftSettings';
import type { ExchangeLog, TachometerSource } from '../domain/tachometerSource';
import type { TripStore } from '../domain/trip';
import { ExchangeLogDialog } from './ExchangeLogDialog';
import { Notice } from './Notice';
import { DiagnosticScreen } from './screens/DiagnosticScreen';
import { FaultScreen } from './screens/FaultScreen';
import { MeasuresScreen } from './screens/MeasuresScreen';
import { ModesScreen } from './screens/ModesScreen';
import { RoadScreen } from './screens/RoadScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SportScreen } from './screens/SportScreen';
import { statusMessage } from './statusMessage';
import { useScreen } from './useScreen';

interface Props {
  profile: CarProfile;
  createCarSource(): TachometerSource;
  createDemoSource(): TachometerSource;
  programCatalogue: ProgramCatalogue;
  tripStore: TripStore;
  shareFile: ShareFile;
}

const UNREADABLE_LOG: ExchangeLog = { wakeUp: 'Journal illisible : la liaison est coupée.', latest: '' };
const USUAL_SETTINGS: ShiftSettings = { profile: 'road', shiftRpm: null, protectsColdEngine: null };

export function App({ profile, createCarSource, createDemoSource, programCatalogue, tripStore, shareFile }: Props) {
  const { screen, detail } = useScreen();
  const { tachometer, car, board, start, stop, readExchangeLog } = useTachometer(profile);
  const recording = useTripRecording(tripStore, shareFile);
  const programUpdate = useProgramUpdate(board?.programInstaller ?? null, programCatalogue);
  const shiftSettings = useShiftSettings(board?.shiftSettings ?? null, programUpdate.installed);
  const [openLog, setOpenLog] = useState<ExchangeLog | null>(null);

  const isStopped = tachometer.status === 'idle' || tachometer.status === 'failed';
  useWakeLock(!isStopped);

  const reading = tachometer.status === 'running' ? tachometer.reading : null;
  const rpm = reading?.kind === 'rpm' ? reading.rpm : null;
  const litLamps = reading?.kind === 'rpm' ? reading.litLamps : 0;

  const settings = shiftSettings.current ?? USUAL_SETTINGS;
  const { coolantTemperature } = car.measures;
  const isCold = coolantTemperature !== undefined && coolantTemperature < WARM_ENGINE_CELSIUS;
  const shiftRpm = lampThresholds(settings, profile.shiftRpm, isCold).at(-1) ?? profile.shiftRpm;
  const warmShiftRpm = settings.shiftRpm ?? profile.shiftRpm;

  const connect = () => void start(createCarSource(), recording.record);
  const showDemo = () => void start(createDemoSource());
  const disconnect = () => {
    stop();
    recording.finish();
  };
  const showLog = async () => setOpenLog(await readExchangeLog().catch(() => UNREADABLE_LOG));

  const connectionNotice = rpm === null && (
    <Notice text={statusMessage(tachometer)} onConnect={isStopped ? connect : undefined} />
  );
  const overheatingNotice = coolantTemperature !== undefined && coolantTemperature >= profile.tooHotCelsius && (
    <Notice isAlert text={`Eau à ${coolantTemperature}\u00a0°C\u00a0: le moteur chauffe trop. Arrête-toi dès que tu peux.`} />
  );
  const rpmOnlyNotice = rpm !== null && car.replyTimes.length === 0 && (
    <Notice text="Ce programme de l’ESP32 ne donne que le régime. S’il y en a un plus récent, il est dans les réglages." />
  );
  // L'ESP32 retient ce réglage : sans rappel, on prendrait la route avec.
  const testNotice = settings.profile === 'standstill-test' && (
    <Notice text="Voyants réglés pour un test à l’arrêt." />
  );
  const urgentNotice = connectionNotice || overheatingNotice || null;

  return (
    <>
      {screen === 'modes' && (
        <ModesScreen
          profile={profile}
          car={car}
          rpmRatio={rpm === null ? null : rpm / scaleMaxRpm(warmShiftRpm)}
          status={statusMessage(tachometer)}
          isStopped={isStopped}
          isUpdateAvailable={programUpdate.available !== undefined}
          onConnect={connect}
          onDemo={showDemo}
          onStop={disconnect}
        />
      )}
      {screen === 'route' && (
        <RoadScreen profile={profile} car={car} rpm={rpm} notice={urgentNotice ?? (rpmOnlyNotice || null)} />
      )}
      {screen === 'sport' && (
        <SportScreen
          profile={profile}
          car={car}
          rpm={rpm}
          litLamps={litLamps}
          shiftRpm={shiftRpm}
          warmShiftRpm={warmShiftRpm}
          isCold={isCold}
          notice={urgentNotice ?? (testNotice || null)}
        />
      )}
      {screen === 'diagnostic' && (
        <DiagnosticScreen car={car} rpm={rpm} notice={urgentNotice ?? (rpmOnlyNotice || null)} />
      )}
      {screen === 'defaut' && <FaultScreen code={detail} faults={car.faults} />}
      {screen === 'mesures' && (
        <MeasuresScreen
          car={car}
          rpm={rpm}
          notice={urgentNotice ?? (rpmOnlyNotice || null)}
          onShowLog={board ? () => void showLog() : undefined}
        />
      )}
      {screen === 'reglages' && (
        <SettingsScreen
          profile={profile}
          shiftSettings={shiftSettings}
          highestRpm={car.highestRpm}
          update={programUpdate}
          recording={recording}
          notice={isStopped ? connectionNotice || null : null}
        />
      )}
      {openLog && <ExchangeLogDialog log={openLog} onClose={() => setOpenLog(null)} />}
    </>
  );
}
