// Phone only: the green bar at the bottom of the screen with the places staff open most, plus Search and Menu.
// Items the signed-in role cannot open are left out.
const ICONS = {
  home: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  patients: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm9 3-4.3-4.3',
  menu: 'M4 7h16M4 12h16M4 17h16',
}

function Icon({ name }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

export default function PhoneTabBar({ items, activePath, onNavigate, onSearch, onMenu, menuOpen }) {
  const tabs = [
    ...items.map(item => ({ ...item, active: activePath === item.path || activePath.startsWith(`${item.path}/`) })),
    { id: 'search', label: 'Search', icon: 'search', onClick: onSearch },
    { id: 'menu', label: 'Menu', icon: 'menu', onClick: onMenu, active: menuOpen },
  ]
  return (
    <nav aria-label="Quick tabs" className="rc-tabbar">
      {tabs.map(tab => (
        <button key={tab.id} type="button" aria-current={tab.active ? 'page' : undefined}
          onClick={tab.onClick || (() => onNavigate(tab))} className={tab.active ? 'rc-tab active' : 'rc-tab'}>
          <span className="rc-tab-icon"><Icon name={tab.icon} /></span>
          <span className="rc-tab-label">{tab.label}</span>
        </button>
      ))}
    </nav>
  )
}
