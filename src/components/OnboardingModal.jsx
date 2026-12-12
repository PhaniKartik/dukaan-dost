import { LANGS } from '../strings.js';

export default function OnboardingModal({ open, currentLang, onChooseLang }) {
  if (!open) return null;

  return (
    <div className="onboard">
      <img src="/icon.svg" alt="" width="72" height="72" />
      <h1>Dukaan Dost</h1>
      <p>Choose your language · अपनी भाषा चुनें · మీ భాష ఎంచుకోండి</p>
      <div className="lang-grid">
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            className={l.code === currentLang ? 'on' : ''}
            onClick={() => onChooseLang(l.code)}
          >
            {l.label}
            <small>{l.en}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
