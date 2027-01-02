import { useEffect } from 'react';
import type { TripRecording } from '../application/useTripRecording';

const MINUTE_MS = 60_000;

export function TripsPanel({ recording }: { recording: TripRecording }) {
  const { trips, hasFailed, refresh, share, remove } = recording;
  useEffect(() => void refresh(), [refresh]);

  return (
    <section className="panel">
      <h2 className="heading">Trajets enregistrés</h2>
      <p className="panel__text">
        Tout ce que dit la voiture est gardé ici, dans le téléphone, appli ouverte. Rien ne part sans toi, et l’appli ne
        relève pas ta position.
      </p>
      {hasFailed && (
        <p role="alert">Le téléphone n’a pas pu enregistrer ou envoyer un trajet. Lui reste-t-il de la place ?</p>
      )}
      {trips?.length === 0 && <p>Aucun pour l’instant : l’enregistrement commence quand le moteur tourne.</p>}
      <ul className="rows">
        {trips?.map((trip) => {
          const date = trip.startedAt.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
          return (
            <li key={trip.id} className="rows__item">
              <span>
                <strong>{date}</strong>
                <span className="rows__description">
                  {durationText(trip.durationMs)}
                  {trip.isOngoing && ', en cours'}
                </span>
              </span>
              <span className="rows__actions">
                {!trip.isOngoing && (
                  <button
                    type="button"
                    className="button button--plain"
                    aria-label={`Supprimer le trajet du ${date}`}
                    onClick={() => void remove(trip)}
                  >
                    Supprimer
                  </button>
                )}
                <button
                  type="button"
                  className="button button--outline"
                  aria-label={`Envoyer le trajet du ${date}`}
                  onClick={() => void share(trip)}
                >
                  Envoyer
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function durationText(durationMs: number): string {
  return durationMs < MINUTE_MS ? 'moins d’une minute' : `${Math.round(durationMs / MINUTE_MS)} min`;
}
