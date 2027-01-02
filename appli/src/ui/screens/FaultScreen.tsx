import type { Faults } from '../../domain/carState';
import { explainFault } from '../../domain/faultCodes';
import { BackLink } from '../BackLink';
import { MeasureList } from '../MeasureList';
import { measureRows } from '../measureRows';
import { SevenSegmentDisplay } from '../SevenSegmentDisplay';

interface Props {
  code: string;
  faults: Faults | null;
}

export function FaultScreen({ code, faults }: Props) {
  const { title, checks } = explainFault(code);
  // Le calculateur ne fige les conditions que d'un seul défaut, sans dire lequel s'il y en a plusieurs.
  const conditions = faults?.codes.length === 1 ? measureRows(faults.conditions.rpm, faults.conditions) : [];

  return (
    <main className="screen page fault">
      <BackLink />
      <SevenSegmentDisplay className="fault__code" digits={5} text={code} label={code} />
      <h1 className="title title--small">{title}</h1>
      {checks.length === 0 && (
        <p className="text">
          Ce code n’est pas dans la liste de l’appli. Cherche « {code} Renault » : les codes des constructeurs ne veulent
          pas dire la même chose d’une marque à l’autre.
        </p>
      )}
      {conditions.length > 0 && (
        <section>
          <h2 className="heading">Au moment du défaut</h2>
          <MeasureList rows={conditions} />
        </section>
      )}
      {checks.length > 0 && (
        <section>
          <h2 className="heading">À vérifier, dans cet ordre</h2>
          <ol className="checks">
            {checks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}
