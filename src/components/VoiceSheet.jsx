import { useEffect, useRef } from 'react';
import { EXAMPLES } from '../strings.js';
import { IconMic } from './Icons.jsx';

function formatEngineBadge(meta) {
  if (!meta || meta.engine === 'manual') return null;
  if (meta.engine === 'ai') {
    const who = meta.provider === 'sarvam' ? 'Sarvam' : meta.provider === 'gemini' ? 'Gemini' : 'AI';
    const label = meta.mode === 'fallback' ? `AI Fallback (${who})` : `AI (${who})`;
    return { cls: 'ai', text: `✨ ${label} · ${meta.ms}ms` };
  }
  return { cls: 'offline', text: `⚡ Offline · ${meta.ms}ms` };
}

export default function VoiceSheet({
  open,
  counterMode,
  onToggleCounterMode,
  messages,
  orb,
  ringRef,
  transcriptOpen,
  transcriptText,
  onTranscriptChange,
  choices,
  confirmState,
  i18n,
  onClose,
  onOrbTap,
  onFinishListening,
  onSendTranscript,
  onRetry,
  onTypeInstead,
  onSelectChoice,
  onConfirmYes,
  onConfirmNo,
  onConfirmEdit,
  onSelectExample,
}) {
  const { tr, code } = i18n;
  const convoRef = useRef(null);
  const transcriptRef = useRef(null);

  useEffect(() => {
    if (convoRef.current) {
      convoRef.current.scrollTop = convoRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    if (transcriptOpen && transcriptRef.current) {
      transcriptRef.current.focus();
    }
  }, [transcriptOpen]);

  if (!open) return null;

  const examples = (EXAMPLES[code] || EXAMPLES.en).slice(0, 4);
  const batchCount = confirmState?.batchSummary?.length || 0;
  const hideExamples = Boolean(confirmState) || transcriptOpen;

  return (
    <div
      className="sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Voice assistant"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet-panel">
        <div className="sheet-top">
          <button
            type="button"
            className={`counter-pill ${counterMode ? 'on' : ''}`}
            aria-pressed={counterMode}
            onClick={onToggleCounterMode}
          >
            <span>{tr('counter_mode')}</span>
            <span>{counterMode ? 'ON' : 'OFF'}</span>
          </button>
        </div>
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
          ✕
        </button>

        <div ref={convoRef} className="convo" aria-live="polite">
          {messages.map((m) => {
            const badge = m.who === 'bot' ? formatEngineBadge(m.meta) : null;
            return (
              <div key={m.id} className={`bubble ${m.who} ${m.cls || ''}`}>
                {m.text}
                {badge && <span className={`engine-pill ${badge.cls}`}>{badge.text}</span>}
                {m.noVoiceNote && <span className="note">🔇 {tr('no_voice')}</span>}
              </div>
            );
          })}
        </div>

        <div className={`orb ${orb.mode}`} aria-hidden="true" onClick={onOrbTap}>
          <div ref={ringRef} className="orb-ring" />
          <IconMic size={40} />
        </div>
        <p className="voice-status">{orb.status}</p>
        {orb.mode === 'listening' && (
          <div className="row-btns center" style={{ marginBottom: 8 }}>
            <button type="button" className="btn primary" onClick={onFinishListening}>
              {tr('done_speaking')}
            </button>
          </div>
        )}

        {transcriptOpen && (
          <div className="transcript">
            <textarea
              ref={transcriptRef}
              rows={2}
              aria-label="What you said (editable)"
              placeholder={tr('type_here')}
              value={transcriptText}
              onChange={(e) => onTranscriptChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSendTranscript();
                }
              }}
            />
            <div className="row-btns">
              <button type="button" className="btn primary" onClick={onSendTranscript}>
                {tr('send')}
              </button>
              <button type="button" className="btn ghost" onClick={onRetry}>
                {tr('retry')}
              </button>
            </div>
          </div>
        )}

        {choices.length > 0 && (
          <div className="row-btns center">
            {choices.map((c) => (
              <button
                key={c.intent}
                type="button"
                className="btn primary big"
                onClick={() => onSelectChoice(c.intent)}
              >
                {c.label[code] || c.label.en}
              </button>
            ))}
          </div>
        )}

        {confirmState && (
          <div className="confirm">
            {confirmState.corrections?.length > 0 && (
              <div className="correction-banner">
                ✏️ {tr('corrected')} {confirmState.corrections.join(' · ')}
              </div>
            )}
            {batchCount > 1 && (
              <ul className="batch-list">
                {confirmState.batchSummary.map((item, idx) => (
                  <li key={`${item}-${idx}`}>{item}</li>
                ))}
              </ul>
            )}
            {confirmState.warning && <p className="warn-text">{confirmState.warning}</p>}
            <div className="row-btns center">
              <button type="button" className="btn primary big" onClick={onConfirmYes}>
                {batchCount > 1 ? tr('yes_all', { count: batchCount }) : tr('yes')}
              </button>
              <button type="button" className="btn ghost big" onClick={onConfirmNo}>
                {tr('no')}
              </button>
            </div>
            <button type="button" className="link" onClick={onConfirmEdit}>
              {tr('edit')}
            </button>
          </div>
        )}

        {!hideExamples && (
          <div className="chips">
            {examples.map((ex) => (
              <button key={ex} type="button" onClick={() => onSelectExample(ex)}>
                {ex}
              </button>
            ))}
          </div>
        )}

        <div className="sheet-foot">
          <button type="button" className="link" onClick={onTypeInstead}>
            {tr('type_instead')}
          </button>
          <button
            type="button"
            className="btn primary round"
            aria-label="Speak"
            onClick={onOrbTap}
          >
            <IconMic size={24} />
          </button>
        </div>
      </div>
    </div>
  );
}
