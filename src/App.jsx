import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { GREETING, LANGS } from './strings.js';
import { classifyYesNo, createI18n, store } from './utils.js';
import {
  finishListening,
  listen,
  mediaRecSupported,
  speak,
  srSupported,
  stopListening,
  stopMeter,
  stopSpeaking,
} from './voice.js';
import { chimeError, chimeListen, chimeSaved } from './earcons.js';
import { IconMic } from './components/Icons.jsx';
import Header from './components/Header.jsx';
import StockView from './components/StockView.jsx';
import KhataView from './components/KhataView.jsx';
import HistoryView from './components/HistoryView.jsx';
import SettingsView from './components/SettingsView.jsx';
import TabBar from './components/TabBar.jsx';
import VoiceSheet from './components/VoiceSheet.jsx';
import ManualFormModal from './components/ManualFormModal.jsx';
import OnboardingModal from './components/OnboardingModal.jsx';
import Toast from './components/Toast.jsx';

const VALID_VIEWS = ['stock', 'khata', 'history', 'settings'];

function getInitialLang() {
  const urlLang = new URLSearchParams(window.location.search).get('lang');
  if (LANGS.some((l) => l.code === urlLang)) {
    store.set('lang', urlLang);
    return urlLang;
  }
  return store.get('lang', null);
}

function getInitialView() {
  const hashView = window.location.hash.slice(1);
  return VALID_VIEWS.includes(hashView) ? hashView : 'stock';
}

export default function App() {
  const [lang, setLang] = useState(getInitialLang);
  const [showOnboard, setShowOnboard] = useState(() => getInitialLang() === null);
  const [view, setView] = useState(getInitialView);
  const [data, setData] = useState({
    products: [],
    customers: [],
    suppliers: [],
    transactions: [],
    orders: [],
    ai: false,
  });
  const [settings, setSettings] = useState(() => ({
    counterMode: store.get('counterMode', false),
    quick: store.get('quick', false),
    autoListen: store.get('autoListen', true),
    speak: store.get('speak', true),
  }));

  const [flashId, setFlashId] = useState(null);
  const [toastState, setToastState] = useState(null);
  const [formModal, setFormModal] = useState(null);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [orb, setOrb] = useState({ mode: 'idle', status: '…' });
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [transcriptText, setTranscriptText] = useState('');
  const [choices, setChoices] = useState([]);
  const [confirmState, setConfirmState] = useState(null);

  const langRef = useRef(lang);
  langRef.current = lang;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const dataRef = useRef(data);
  dataRef.current = data;
  const sheetOpenRef = useRef(sheetOpen);
  sheetOpenRef.current = sheetOpen;

  const pendingRef = useRef(null);
  const proposalRef = useRef(null);
  const lastTextRef = useRef('');
  const greetedRef = useRef(false);
  const noVoiceWarnedRef = useRef(false);
  const ringRef = useRef(null);
  const msgIdRef = useRef(1);
  const toastTimerRef = useRef(null);
  const flashTimerRef = useRef(null);

  const i18n = useMemo(() => createI18n(lang), [lang]);

  useEffect(() => {
    document.documentElement.lang = i18n.code;
  }, [i18n.code]);

  const showToast = useCallback((text, withUndo = false) => {
    setToastState({ text, withUndo });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastState(null), 6000);
  }, []);

  useEffect(() => {
    api('/api/state')
      .then((res) => setData(res))
      .catch((e) => showToast(`Server error: ${e.message}`));
  }, [showToast]);

  const changeView = useCallback((v) => {
    setView(v);
    window.scrollTo({ top: 0 });
  }, []);

  const triggerFlash = useCallback((id) => {
    if (!id) return;
    setFlashId(id);
    clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashId(null), 1800);
  }, []);

  const addBubble = useCallback((text, who = 'bot', cls = '', meta = null) => {
    const id = msgIdRef.current++;
    setMessages((prev) => [...prev, { id, text, who, cls, meta, noVoiceNote: false }]);
    return id;
  }, []);

  const resetPanels = useCallback(() => {
    setTranscriptOpen(false);
    setChoices([]);
    setConfirmState(null);
  }, []);

  const showTranscriptEditor = useCallback((text) => {
    setTranscriptText(text || '');
    setTranscriptOpen(true);
  }, []);

  const say = useCallback(
    async (text, bubbleId) => {
      if (!settingsRef.current.speak) return;
      const cur = createI18n(langRef.current);
      setOrb({ mode: 'speaking', status: cur.tr('speaking') });
      const ok = await speak(text, cur.speechLang);
      if (!ok && bubbleId && !noVoiceWarnedRef.current) {
        noVoiceWarnedRef.current = true;
        setMessages((prev) =>
          prev.map((m) => (m.id === bubbleId ? { ...m, noVoiceNote: true } : m))
        );
      }
      if (sheetOpenRef.current) {
        setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
      }
    },
    []
  );

  const doListen = useCallback(async ({ continuous = true, silenceMs = 2600 } = {}) => {
    const cur = createI18n(langRef.current);
    setOrb({ mode: 'listening', status: cur.tr('listening') });
    if (settingsRef.current.counterMode) chimeListen();
    const r = await listen(cur.speechLang, {
      sttProvider: dataRef.current.stt ? dataRef.current.sttProvider : null,
      continuous,
      silenceMs,
      onLevel: (lvl) => {
        if (ringRef.current) {
          ringRef.current.style.transform = `scale(${1 + lvl * 0.6})`;
        }
      },
      onProcessing: () => setOrb({ mode: 'thinking', status: cur.tr('thinking') }),
      onFallback: () => setOrb({ mode: 'listening', status: cur.tr('listening') }),
      onInterim: (t) => setOrb({ mode: 'listening', status: `“${t}”` }),
    });
    if (r.error) {
      if (r.error === 'cloud-stt-error') {
        chimeError();
        addBubble(r.detail || 'Cloud speech recognition failed.', 'bot', 'error');
        setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
        showTranscriptEditor('');
        return null;
      }
      const key =
        {
          'not-allowed': 'mic_blocked',
          'service-not-allowed': 'mic_blocked',
          unsupported: 'no_sr',
          aborted: null,
        }[r.error] ?? 'no_speech';
      setOrb({ mode: 'idle', status: cur.tr(key || 'tap_to_speak') });
      if (key === 'mic_blocked' || key === 'no_sr') {
        showTranscriptEditor('');
      }
      return null;
    }
    return r;
  }, [addBubble, showTranscriptEditor]);

  const applyProposalRef = useRef(null);
  const cancelProposalRef = useRef(null);
  const listenCommandRef = useRef(null);
  const listenConfirmRef = useRef(null);
  const submitTextRef = useRef(null);

  const handleResponse = useCallback(
    async (res) => {
      const cur = createI18n(langRef.current);
      resetPanels();

      if (res.view === 'khata') changeView('khata');
      else if (
        res.view === 'low' ||
        (res.highlight?.length && dataRef.current.products.some((p) => p.id === res.highlight))
      ) {
        changeView('stock');
      }
      triggerFlash(res.highlight);

      if (res.kind === 'undo') {
        pendingRef.current = null;
        proposalRef.current = null;
        const r = await api('/api/undo', { lang: cur.code });
        setData(r.state);
        if (r.ok) chimeSaved();
        else chimeError();
        const bid = addBubble(r.message, 'bot', r.ok ? 'done' : 'error');
        await say(r.message, bid);
        if (!settingsRef.current.speak) {
          setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
        }
        if (settingsRef.current.counterMode && sheetOpenRef.current) {
          listenCommandRef.current();
        }
        return;
      }

      if (res.kind === 'confirm') {
        const actions = res.actions?.length ? res.actions : res.action ? [res.action] : [];
        proposalRef.current = {
          action: res.action,
          actions,
          batchSummary: res.batchSummary || [],
          corrections: res.corrections || [],
        };
        pendingRef.current = null;
        if ((settingsRef.current.quick || settingsRef.current.counterMode) && !res.risky) {
          return applyProposalRef.current();
        }
        const bid = addBubble(res.message, 'bot', '', res.meta);
        setConfirmState({
          warning: res.warning || '',
          batchSummary: res.batchSummary || [],
          corrections: res.corrections || [],
        });
        await say(res.message, bid);
        if (
          (settingsRef.current.autoListen || settingsRef.current.counterMode) &&
          proposalRef.current &&
          sheetOpenRef.current
        ) {
          listenConfirmRef.current();
        } else {
          setOrb({ mode: 'idle', status: cur.tr('say_yes_no') });
        }
        return;
      }

      if (res.kind === 'ask') {
        pendingRef.current = res.context;
        const bid = addBubble(res.message, 'bot', '', res.meta);
        if (res.choices?.length) setChoices(res.choices);
        await say(res.message, bid);
        if (
          (settingsRef.current.autoListen || settingsRef.current.counterMode) &&
          pendingRef.current &&
          sheetOpenRef.current
        ) {
          listenCommandRef.current();
        } else if (!settingsRef.current.speak) {
          setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
        }
        return;
      }

      pendingRef.current = null;
      const bid = addBubble(res.message, 'bot', res.kind === 'error' ? 'error' : '', res.meta);
      if (res.kind === 'error') {
        chimeError();
        showTranscriptEditor(lastTextRef.current);
      }
      await say(res.message, bid);
      if (!settingsRef.current.speak) {
        setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
      }
      if (res.kind !== 'error' && settingsRef.current.counterMode && sheetOpenRef.current) {
        listenCommandRef.current();
      }
    },
    [addBubble, changeView, resetPanels, say, showTranscriptEditor, triggerFlash]
  );

  const applyProposal = useCallback(async () => {
    const proposal = proposalRef.current;
    if (!proposal) return;
    proposalRef.current = null;
    resetPanels();
    const cur = createI18n(langRef.current);
    try {
      const payload =
        proposal.actions?.length > 1
          ? { actions: proposal.actions, lang: cur.code }
          : { action: proposal.action || proposal.actions?.[0], lang: cur.code };
      const r = await api('/api/apply', payload);
      setData(r.state);
      triggerFlash(r.tx?.productId || r.tx?.customerId || r.tx?.supplierId);
      if (r.ok) {
        chimeSaved();
        showToast(cur.tr('saved'), true);
      } else {
        chimeError();
      }
      const bid = addBubble(r.message, 'bot', r.ok ? 'done' : 'error');
      await say(r.message, bid);
      if (!settingsRef.current.speak) {
        setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
      }
      if (r.ok && settingsRef.current.counterMode && sheetOpenRef.current) {
        listenCommandRef.current();
      }
    } catch (e) {
      chimeError();
      addBubble(e.message, 'bot', 'error');
      setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
    }
  }, [addBubble, resetPanels, say, showToast, triggerFlash]);

  const cancelProposal = useCallback(async () => {
    proposalRef.current = null;
    resetPanels();
    const cur = createI18n(langRef.current);
    const r = await api('/api/cancel', { lang: cur.code });
    const bid = addBubble(r.message);
    await say(r.message, bid);
    if (!settingsRef.current.speak) {
      setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
    }
    if (settingsRef.current.counterMode && sheetOpenRef.current) {
      listenCommandRef.current();
    }
  }, [addBubble, resetPanels, say]);

  const submitText = useCallback(
    async (text, alternatives = []) => {
      const cur = createI18n(langRef.current);
      resetPanels();
      lastTextRef.current = text;
      addBubble(text, 'user');
      setOrb({ mode: 'thinking', status: cur.tr('thinking') });
      try {
        const res = await api('/api/command', {
          text,
          alternatives,
          lang: cur.code,
          context: pendingRef.current,
        });
        await handleResponse(res);
      } catch (e) {
        addBubble(e.message, 'bot', 'error');
        setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
      }
    },
    [addBubble, handleResponse, resetPanels]
  );

  const submitStructured = useCallback(
    async (structured) => {
      const cur = createI18n(langRef.current);
      resetPanels();
      setOrb({ mode: 'thinking', status: cur.tr('thinking') });
      try {
        const res = await api('/api/command', { structured, lang: cur.code });
        await handleResponse(res);
      } catch (e) {
        addBubble(e.message, 'bot', 'error');
        setOrb({ mode: 'idle', status: cur.tr('tap_to_speak') });
      }
    },
    [addBubble, handleResponse, resetPanels]
  );

  const listenCommand = useCallback(async () => {
    const cur = createI18n(langRef.current);
    resetPanels();
    const canListen = srSupported || (Boolean(dataRef.current.stt) && mediaRecSupported);
    if (!canListen) {
      setOrb({ mode: 'idle', status: cur.tr('no_sr') });
      showTranscriptEditor('');
      return;
    }
    const r = await doListen();
    if (!r || !sheetOpenRef.current) return;
    if (r.confidence > 0 && r.confidence < 0.4) {
      addBubble(r.text, 'user');
      const bid = addBubble(cur.tr('unclear'), 'bot', 'error');
      showTranscriptEditor(r.text);
      await say(cur.tr('unclear'), bid);
      return;
    }
    await submitText(r.text, r.alternatives);
  }, [addBubble, doListen, resetPanels, say, showTranscriptEditor, submitText]);

  const listenConfirm = useCallback(async () => {
    const cur = createI18n(langRef.current);
    setOrb({ mode: 'listening', status: cur.tr('say_yes_no') });
    const r = await doListen({ continuous: false });
    if (!proposalRef.current || !sheetOpenRef.current) return;
    if (!r) {
      setOrb({ mode: 'idle', status: cur.tr('say_yes_no') });
      return;
    }
    const ans = classifyYesNo(r.text);
    if (ans === 'yes') {
      addBubble(r.text, 'user');
      return applyProposal();
    }
    if (ans === 'no') {
      addBubble(r.text, 'user');
      return cancelProposal();
    }
    proposalRef.current = null;
    return submitText(r.text, r.alternatives);
  }, [addBubble, applyProposal, cancelProposal, doListen, submitText]);

  applyProposalRef.current = applyProposal;
  cancelProposalRef.current = cancelProposal;
  listenCommandRef.current = listenCommand;
  listenConfirmRef.current = listenConfirm;
  submitTextRef.current = submitText;

  const openSheet = useCallback(() => {
    sheetOpenRef.current = true;
    setSheetOpen(true);
    resetPanels();
    if (!greetedRef.current) {
      greetedRef.current = true;
      const g = GREETING[langRef.current || 'en'];
      const bid = addBubble(g);
      say(g, bid).then(() => {
        if (sheetOpenRef.current) listenCommand();
      });
    } else {
      listenCommand();
    }
  }, [addBubble, listenCommand, resetPanels, say]);

  const closeSheet = useCallback(() => {
    stopListening();
    stopSpeaking();
    stopMeter();
    pendingRef.current = null;
    proposalRef.current = null;
    sheetOpenRef.current = false;
    setSheetOpen(false);
  }, []);

  const handleChooseLang = useCallback((code) => {
    langRef.current = code;
    setLang(code);
    store.set('lang', code);
    noVoiceWarnedRef.current = false;
    setShowOnboard(false);
  }, []);

  const handleChangeSetting = useCallback((key, value) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      settingsRef.current = next;
      return next;
    });
    store.set(key, value);
  }, []);

  const handleUndo = useCallback(async () => {
    setToastState(null);
    const cur = createI18n(langRef.current);
    const r = await api('/api/undo', { lang: cur.code });
    setData(r.state);
    showToast(r.message);
    if (settingsRef.current.speak) speak(r.message, cur.speechLang);
  }, [showToast]);

  const handleClearOrders = useCallback(async () => {
    const r = await api('/api/orders/clear', {});
    setData(r.state);
  }, []);

  const handleReset = useCallback(async () => {
    const r = await api('/api/reset', {});
    setData(r.state);
  }, []);

  const handleSetThreshold = useCallback((product) => {
    setFormModal({ kind: 'threshold', preset: { productId: product.id } });
  }, []);

  const handleSaveThreshold = useCallback(
    async (productId, threshold) => {
      if (!(Number(threshold) >= 0)) return;
      setFormModal(null);
      const r = await api('/api/products/threshold', {
        productId,
        threshold: Number(threshold),
      });
      setData(r.state);
      triggerFlash(productId);
      showToast(createI18n(langRef.current).tr('saved'));
    },
    [showToast, triggerFlash]
  );

  const handleOrder = useCallback(
    (product) => {
      sheetOpenRef.current = true;
      setSheetOpen(true);
      greetedRef.current = true;
      submitStructured({ intent: 'restock', productId: product.id, quantity: product.suggest });
    },
    [submitStructured]
  );

  const handleCheckProduct = useCallback(
    (productId) => {
      sheetOpenRef.current = true;
      setSheetOpen(true);
      greetedRef.current = true;
      submitStructured({ intent: 'check_stock', productId });
    },
    [submitStructured]
  );

  const handleManualSubmit = useCallback(
    (structured) => {
      setFormModal(null);
      sheetOpenRef.current = true;
      setSheetOpen(true);
      resetPanels();
      greetedRef.current = true;
      submitStructured(structured);
    },
    [resetPanels, submitStructured]
  );

  return (
    <>
      <Header
        tr={i18n.tr}
        langLabel={i18n.langLabel}
        speak={settings.speak}
        counterMode={settings.counterMode}
        onToggleSpeak={() => {
          const next = !settingsRef.current.speak;
          if (!next) stopSpeaking();
          handleChangeSetting('speak', next);
        }}
        onToggleCounterMode={() => handleChangeSetting('counterMode', !settingsRef.current.counterMode)}
        onOpenLang={() => setShowOnboard(true)}
      />

      <main>
        {view === 'stock' && (
          <StockView
            data={data}
            i18n={i18n}
            flashId={flashId}
            onOpenForm={(kind, preset) => setFormModal({ kind, preset })}
            onOrder={handleOrder}
            onClearOrders={handleClearOrders}
            onCheckProduct={handleCheckProduct}
            onSetThreshold={handleSetThreshold}
          />
        )}
        {view === 'khata' && (
          <KhataView
            customers={data.customers}
            suppliers={data.suppliers || []}
            transactions={data.transactions}
            products={data.products}
            i18n={i18n}
            flashId={flashId}
            onOpenForm={(kind, preset) => setFormModal({ kind, preset })}
          />
        )}
        {view === 'history' && (
          <HistoryView data={data} i18n={i18n} onUndo={handleUndo} />
        )}
        {view === 'settings' && (
          <SettingsView
            lang={lang}
            data={data}
            settings={settings}
            i18n={i18n}
            onChooseLang={handleChooseLang}
            onChangeSetting={handleChangeSetting}
            onReset={handleReset}
          />
        )}
      </main>

      <button
        type="button"
        className="mic-fab"
        aria-label="Talk to Dukaan Dost"
        onClick={openSheet}
      >
        <span className="mic-ic" aria-hidden="true">
          <IconMic size={20} />
        </span>
        <span>{i18n.tr('talk')}</span>
      </button>

      <TabBar view={view} onChangeView={changeView} tr={i18n.tr} />

      <VoiceSheet
        open={sheetOpen}
        counterMode={settings.counterMode}
        onToggleCounterMode={() => {
          const next = !settingsRef.current.counterMode;
          handleChangeSetting('counterMode', next);
          if (next && orb.mode === 'idle' && !proposalRef.current && !transcriptOpen) {
            listenCommand();
          }
        }}
        messages={messages}
        orb={orb}
        ringRef={ringRef}
        transcriptOpen={transcriptOpen}
        transcriptText={transcriptText}
        onTranscriptChange={setTranscriptText}
        choices={choices}
        confirmState={confirmState}
        i18n={i18n}
        onClose={closeSheet}
        onOrbTap={() => {
          if (orb.mode === 'listening') {
            finishListening();
            return;
          }
          stopSpeaking();
          if (proposalRef.current) listenConfirm();
          else listenCommand();
        }}
        onFinishListening={() => finishListening()}
        onSendTranscript={() => {
          const v = transcriptText.trim();
          if (v) {
            stopListening();
            submitText(v);
          }
        }}
        onRetry={() => {
          stopSpeaking();
          listenCommand();
        }}
        onTypeInstead={() => {
          stopListening();
          setOrb({ mode: 'idle', status: '' });
          showTranscriptEditor('');
        }}
        onSelectChoice={(intent) => {
          stopListening();
          submitStructured({ ...pendingRef.current, intent });
        }}
        onConfirmYes={() => {
          stopListening();
          stopSpeaking();
          applyProposal();
        }}
        onConfirmNo={() => {
          stopListening();
          stopSpeaking();
          cancelProposal();
        }}
        onConfirmEdit={() => {
          stopListening();
          stopSpeaking();
          proposalRef.current = null;
          resetPanels();
          showTranscriptEditor(lastTextRef.current);
        }}
        onSelectExample={(ex) => {
          stopListening();
          submitText(ex);
        }}
      />

      <ManualFormModal
        modal={formModal}
        products={data.products}
        customers={data.customers}
        suppliers={data.suppliers || []}
        i18n={i18n}
        onClose={() => setFormModal(null)}
        onSubmit={handleManualSubmit}
        onSaveThreshold={handleSaveThreshold}
      />

      <OnboardingModal
        open={showOnboard}
        currentLang={lang}
        onChooseLang={handleChooseLang}
      />

      <Toast toastState={toastState} tr={i18n.tr} onUndo={handleUndo} />
    </>
  );
}
