import { IconHistory, IconKhata, IconSettings, IconStock } from './Icons.jsx';

const TABS = [
  { id: 'stock', Icon: IconStock, key: 'stock' },
  { id: 'khata', Icon: IconKhata, key: 'khata' },
  { id: 'history', Icon: IconHistory, key: 'history' },
  { id: 'settings', Icon: IconSettings, key: 'settings' },
];

export default function TabBar({ view, onChangeView, tr }) {
  return (
    <nav className="tabs" role="tablist">
      {TABS.map(({ id, Icon, key }) => (
        <button
          key={id}
          role="tab"
          aria-selected={view === id}
          className={view === id ? 'active' : ''}
          onClick={() => onChangeView(id)}
        >
          <span className="tab-ic">
            <Icon size={22} />
          </span>
          <b>{tr(key)}</b>
        </button>
      ))}
    </nav>
  );
}
