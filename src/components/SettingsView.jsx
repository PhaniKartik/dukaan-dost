import { useEffect, useState } from 'react';
import { EXAMPLES, LANGS } from '../strings.js';
import { mediaRecSupported, srSupported, ttsSupported, voiceFor } from '../voice.js';

export default function SettingsView({
  lang,
  data,
  settings,
  i18n,
  onChooseLang,
  onChangeSetting,
  onReset,
}) {
  const { tr, speechLang, code } = i18n;
  const [, setVoiceTick] = useState(0);

  useEffect(() => {
    if (!ttsSupported) return;
    const onVoices = () => setVoiceTick((n) => n + 1);
    speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
  }, []);

  const voice = voiceFor(speechLang);
  const examples = EXAMPLES[code] || EXAMPLES.en;
  const sarvamReady = Boolean(data?.sarvam);
  const sttReady = (sarvamReady && mediaRecSupported) || srSupported;
  const ttsReady = sarvamReady || Boolean(voice);
  const aiReady = Boolean(data?.ai);

  const handleReset = () => {
    if (window.confirm(tr('reset_confirm'))) {
      onReset();
    }
  };

  return (
    <section className="view" aria-label={tr('settings')}>
      <div className="card">
        <h2>{tr('language')}</h2>
        <div className="lang-grid small">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              className={l.code === lang ? 'on' : ''}
              onClick={() => onChooseLang(l.code)}
            >
              {l.label}
              <small>{l.en}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.counterMode}
            onChange={(e) => onChangeSetting('counterMode', e.target.checked)}
          />
          <span>
            <b>{tr('counter_mode')}</b>
            <small>{tr('counter_mode_desc')}</small>
          </span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.quick}
            onChange={(e) => onChangeSetting('quick', e.target.checked)}
          />
          <span>
            <b>{tr('quick_mode')}</b>
            <small>{tr('quick_mode_desc')}</small>
          </span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.autoListen}
            onChange={(e) => onChangeSetting('autoListen', e.target.checked)}
          />
          <span>
            <b>{tr('auto_listen')}</b>
            <small>{tr('auto_listen_desc')}</small>
          </span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.speak}
            onChange={(e) => onChangeSetting('speak', e.target.checked)}
          />
          <span>
            <b>{tr('speak_replies')}</b>
            <small>{tr('speak_replies_desc')}</small>
          </span>
        </label>
      </div>

      <div className="card">
        <h2>{tr('status')}</h2>
        <ul className="status-list">
          <li>
            <span>{tr('speech_input')}</span>
            <b>
              <span className={sttReady ? 'ok' : 'bad'}>
                {sarvamReady && mediaRecSupported
                  ? `Sarvam AI (${speechLang})`
                  : srSupported
                    ? `${tr('available')} (${speechLang})`
                    : tr('unavailable')}
              </span>
            </b>
          </li>
          <li>
            <span>{tr('speech_output')}</span>
            <b>
              <span className={ttsReady ? 'ok' : 'bad'}>
                {sarvamReady
                  ? `Sarvam Bulbul (${speechLang})`
                  : voice
                    ? voice.name
                    : ttsSupported
                      ? tr('no_voice')
                      : tr('unavailable')}
              </span>
            </b>
          </li>
          <li>
            <span>{tr('ai_parser')}</span>
            <b>
              <span className={aiReady ? 'ok' : 'bad'}>
                {aiReady ? `${tr('ai_on')} (${data.aiProvider || 'AI'})` : tr('ai_off')}
              </span>
            </b>
          </li>
        </ul>
      </div>

      <div className="card">
        <h2>{tr('examples')}</h2>
        <ul className="examples">
          {examples.map((ex) => (
            <li key={ex}>“{ex}”</li>
          ))}
        </ul>
      </div>

      <button type="button" className="btn danger wide" onClick={handleReset}>
        {tr('reset_demo')}
      </button>
    </section>
  );
}
