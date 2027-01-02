import type { ProgramUpdate } from '../application/useProgramUpdate';
import type { ShiftSettingsControl } from '../application/useShiftSettings';
import { Modal } from './Modal';
import { ProgramPanel } from './ProgramPanel';
import { ShiftSettingsPanel } from './ShiftSettingsPanel';

interface Props {
  shiftSettings: ShiftSettingsControl;
  update: ProgramUpdate;
  onClose(): void;
}

export function SettingsDialog({ shiftSettings, update, onClose }: Props) {
  const isInstalling = update.installation.status !== 'none';

  return (
    <Modal title="Réglages de l’ESP32" onClose={onClose}>
      {shiftSettings.current && !isInstalling && (
        <ShiftSettingsPanel settings={shiftSettings.current} control={shiftSettings} />
      )}
      <ProgramPanel update={update} />
    </Modal>
  );
}
