import type { ReactNode } from 'react';
import type { ProgramUpdate } from '../../application/useProgramUpdate';
import type { ShiftSettingsControl } from '../../application/useShiftSettings';
import type { TripRecording } from '../../application/useTripRecording';
import type { CarProfile } from '../../domain/carProfile';
import { ProgramPanel } from '../ProgramPanel';
import { ShiftOptions, ShiftRpmPanel } from '../ShiftSettingsPanel';
import { TripsPanel } from '../TripsPanel';

interface Props {
  profile: CarProfile;
  shiftSettings: ShiftSettingsControl;
  highestRpm: number;
  update: ProgramUpdate;
  recording: TripRecording;
  notice: ReactNode;
}

export function SettingsScreen({ profile, shiftSettings, highestRpm, update, recording, notice }: Props) {
  const settings = shiftSettings.current;
  const isInstalling = update.installation.status !== 'none';

  return (
    <main className="screen split settings">
      <section className="split__main">
        <header className="split__header">
          <span className="split__title">Réglages</span>
          <a className="link" href="#modes">
            Changer de mode
          </a>
        </header>
        {settings ? (
          <ShiftRpmPanel profile={profile} settings={settings} control={shiftSettings} highestRpm={highestRpm} />
        ) : (
          <p className="text">Les voyants se règlent une fois connecté à l’ESP32 : c’est lui qui garde les réglages.</p>
        )}
        {notice}
      </section>

      <section className="split__aside">
        {settings && !isInstalling && <ShiftOptions settings={settings} control={shiftSettings} />}
        {update.installed !== undefined && <ProgramPanel update={update} />}
        {!isInstalling && <TripsPanel recording={recording} />}
      </section>
    </main>
  );
}
