interface Props {
  text: string;
  isAlert?: boolean;
  onConnect?: (() => void) | undefined;
}

// Ce qui empêche l'écran de montrer ses valeurs, ou qu'il ne faut pas manquer en roulant.
export function Notice({ text, isAlert = false, onConnect }: Props) {
  return (
    <div className={`notice${isAlert ? ' notice--alert' : ''}`}>
      <p className="notice__text" role={isAlert ? 'alert' : 'status'}>
        {text}
      </p>
      {onConnect && (
        <button type="button" className="button button--quiet" onClick={onConnect}>
          Connecter
        </button>
      )}
    </div>
  );
}
