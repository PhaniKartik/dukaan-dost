export default function Header({ tr, langLabel, onOpenLang }) {
  return (
    <header className="topbar">
      <div className="brand">
        <img src="/icon.svg" alt="" width="36" height="36" />
        <div>
          <h1>{tr('title')}</h1>
          <p className="tagline">{tr('tagline')}</p>
        </div>
      </div>
      <button className="chip" aria-label="Change language" onClick={onOpenLang}>
        {langLabel}
      </button>
    </header>
  );
}
