import { type ReactNode, useEffect, useRef } from 'react';

interface Props {
  title: string;
  onClose(): void;
  children: ReactNode;
  actions?: ReactNode;
}

export function Modal({ title, onClose, children, actions }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);

  return (
    <dialog ref={dialog} className="modal" onClose={onClose} aria-label={title}>
      <h2 className="modal__title">{title}</h2>
      {children}
      <div className="modal__actions">
        {actions}
        <button type="button" className="button button--secondary" onClick={() => dialog.current?.close()}>
          Fermer
        </button>
      </div>
    </dialog>
  );
}
