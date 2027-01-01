import { useCallback, useEffect, useRef, useState } from 'react';
import { findUpdate, type Program, type PublishedProgram } from '../domain/program';
import {
  InstallError,
  type InstallFailure,
  type InstallStep,
  type ProgramCatalogue,
  type ProgramInstaller,
} from '../domain/programInstaller';

export type Installation =
  | { status: 'none' }
  | { status: 'downloading' }
  | { status: 'running'; step: InstallStep }
  | { status: 'done' }
  | { status: 'failed'; failure: InstallFailure };

export interface ProgramUpdate {
  /** undefined tant qu'on ne sait pas, null si l'ESP32 est trop ancien pour répondre */
  installed: Program | null | undefined;
  /** null si le catalogue est injoignable */
  published: PublishedProgram[] | null;
  available: PublishedProgram | undefined;
  installation: Installation;
  install(program: PublishedProgram): Promise<void>;
  cancel(): void;
  dismiss(): void;
}

/** @param installer celui de l'ESP32 connecté, null sinon */
export function useProgramUpdate(installer: ProgramInstaller | null, catalogue: ProgramCatalogue): ProgramUpdate {
  const [installed, setInstalled] = useState<Program | null>();
  const [published, setPublished] = useState<PublishedProgram[] | null>(null);
  const [installation, setInstallation] = useState<Installation>({ status: 'none' });
  const cancellation = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!installer) return;
    let isCurrent = true;
    installer.readInstalledProgram().then(
      (program) => isCurrent && setInstalled(program),
      () => undefined, // liaison coupée pendant la lecture : on reste sans réponse
    );
    catalogue.list().then(
      (programs) => isCurrent && setPublished(programs),
      () => isCurrent && setPublished(null),
    );
    return () => {
      isCurrent = false;
      cancellation.current?.abort();
      setInstalled(undefined);
      setInstallation({ status: 'none' });
    };
  }, [installer, catalogue]);

  const install = useCallback(
    async (program: PublishedProgram) => {
      if (!installer) return;
      const controller = new AbortController();
      cancellation.current = controller;
      setInstallation({ status: 'downloading' });
      try {
        const binary = await catalogue.download(program).catch((cause: unknown) => {
          throw new InstallError('download-failed', { cause });
        });
        const running = await installer.install(binary, {
          onStep: (step) => setInstallation({ status: 'running', step }),
          signal: controller.signal,
        });
        setInstalled(running);
        const isTheNewOne = running?.name === program.name && running.version === program.version;
        setInstallation(isTheNewOne ? { status: 'done' } : { status: 'failed', failure: 'rolled-back' });
      } catch (error) {
        if (!(error instanceof InstallError)) throw error;
        setInstallation(
          error.failure === 'cancelled' ? { status: 'none' } : { status: 'failed', failure: error.failure },
        );
      }
    },
    [installer, catalogue],
  );

  const cancel = useCallback(() => cancellation.current?.abort(), []);
  const dismiss = useCallback(() => setInstallation({ status: 'none' }), []);

  return {
    installed,
    published,
    available: installed && published ? findUpdate(installed, published) : undefined,
    installation,
    install,
    cancel,
    dismiss,
  };
}
