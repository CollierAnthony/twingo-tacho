import type { ExchangeLog } from '../domain/tachometerSource';
import { Modal } from './Modal';

interface Props {
  log: ExchangeLog;
  onClose(): void;
}

export function ExchangeLogDialog({ log, onClose }: Props) {
  const text = [log.wakeUp, log.latest].filter(Boolean).join('\n…\n');

  return (
    <Modal
      title="Journal des échanges"
      onClose={onClose}
      actions={
        text && (
          <button type="button" className="button" onClick={() => void navigator.clipboard.writeText(text)}>
            Copier
          </button>
        )
      }
    >
      <pre className="exchange-log">
        {text || 'Aucun échange avec la voiture. Avec le programme « table », c’est normal.'}
      </pre>
    </Modal>
  );
}
