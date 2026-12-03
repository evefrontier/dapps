export type ConsoleTab = 'dapp' | 'overview' | 'airlock' | 'settings'

const LABEL: Record<ConsoleTab, string> = {
  dapp: 'Dapp',
  overview: 'Overview',
  airlock: 'Airlock',
  settings: 'Settings',
}

/**
 * The tabs above the main panel: a diamond (filled and orange when active)
 * and the tab's name.
 */
const TabRail = ({
  tabs,
  active,
  onSelect,
}: {
  tabs: ConsoleTab[]
  active: ConsoleTab
  onSelect: (tab: ConsoleTab) => void
}) => (
  <div className="rail" role="tablist">
    {tabs.map((tab) => (
      <button
        key={tab}
        type="button"
        className="tab"
        role="tab"
        aria-selected={tab === active}
        onClick={() => onSelect(tab)}
      >
        <span className="dia" aria-hidden="true" />
        <span className="tl">{LABEL[tab]}</span>
      </button>
    ))}
  </div>
)

export default TabRail
