import type { ProgramUpdate } from '../application/useProgramUpdate';
import type { ShiftProfileChoice } from '../application/useShiftProfile';
import { Modal } from './Modal';
import { ProgramPanel } from './ProgramPanel';
import { ShiftProfilePanel } from './ShiftProfilePanel';

interface Props {
  shiftProfile: ShiftProfileChoice;
  update: ProgramUpdate;
  onClose(): void;
}

export function SettingsDialog({ shiftProfile, update, onClose }: Props) {
  const isInstalling = update.installation.status !== 'none';

  return (
    <Modal title="Réglages de l’ESP32" onClose={onClose}>
      {shiftProfile.current && !isInstalling && <ShiftProfilePanel choice={shiftProfile} />}
      <ProgramPanel update={update} />
    </Modal>
  );
}
