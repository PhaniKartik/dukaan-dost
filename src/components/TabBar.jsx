const TABS = [
  { id: 'stock', icon: '📦', key: 'stock' },
  { id: 'khata', icon: '📒', key: 'khata' },
  { id: 'history', icon: '🕘', key: 'history' },
  { id: 'settings', icon: '⚙️', key: 'settings' },
];

export default function TabBar({ view, onChangeView, tr }) {
  return (
    <nav className="tabs" role="tablist">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={view === tab.id}
          className={view === tab.id ? 'active' : ''}
          onClick={() => onChangeView(tab.id)}
        >
          <span>{tab.icon}</span>
          <b>{tr(tab.key)}</b>
        </button>
      ))}
    </nav>
  );
}
