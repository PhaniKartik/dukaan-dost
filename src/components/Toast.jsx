export default function Toast({ toastState, tr, onUndo }) {
  if (!toastState) return null;

  return (
    <div className="toast" role="status">
      <span>{toastState.text}</span>
      {toastState.withUndo && (
        <button type="button" onClick={onUndo}>
          {tr('undo')}
        </button>
      )}
    </div>
  );
}
