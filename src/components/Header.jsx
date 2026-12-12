export default function Header({
  tr,
  langLabel,
  speak,
  counterMode,
  onToggleSpeak,
  onToggleCounterMode,
  onOpenLang,
}) {
  return (
    <header className="topbar">
      <div className="brand">
        <img src="/icon.svg" alt="" width="36" height="36" />
        <div>
          <h1>{tr('title')}</h1>
          <p className="tagline">{tr('tagline')}</p>
        </div>
      </div>
      <div className="topbar-actions">
        <button
          type="button"
          className={`chip icon-chip ${speak ? '' : 'muted'}`}
          aria-label={tr('speak_replies')}
          aria-pressed={!speak}
          title={tr('speak_replies')}
          onClick={onToggleSpeak}
        >
          {speak ? '🔊' : '🤫'}
        </button>
        <button
          type="button"
          className={`chip icon-chip ${counterMode ? 'on' : ''}`}
          aria-label={tr('counter_mode')}
          aria-pressed={counterMode}
          title={tr('counter_mode')}
          onClick={onToggleCounterMode}
        >
          ⚡
        </button>
        <button type="button" className="chip" aria-label="Change language" onClick={onOpenLang}>
          {langLabel}
        </button>
      </div>
    </header>
  );
}
