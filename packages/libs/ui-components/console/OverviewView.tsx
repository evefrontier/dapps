import { type ReactNode, useState } from 'react'

const FUEL_SEGMENTS = 10

/** Output, draw and headroom (MW, already formatted) and the bar's fill. */
export interface PowerReadouts {
  outputMw: string
  drawMw: string
  headroomMw: string
  /** True when the grid produces any power, however little. */
  hasOutput: boolean
  /** Draw as a share of output, 0 to 100. */
  gaugePercent: number
}

export interface FuelData {
  /** How full the tank is, 0 to 1. */
  fraction: number
  low: boolean
  /** The projected amount now, e.g. "620". */
  amount: string
  capacity: string
  /** What `amount` and `capacity` count, e.g. "kg". */
  unit?: string
  /** e.g. "2 h 03 m", or "—" while nothing burns. */
  timeRemaining: string
  /** When the fuel was last settled, e.g. "3 min ago". */
  settledAgo: string
}

/** One module in a section. `tone` colours the value: a generator, or offline. */
export interface SectionModuleData {
  id: string
  name: string
  code: string
  value: string
  tone?: 'gen' | 'off'
}

/** A section row; opens to list its modules. */
export interface OverviewSectionData {
  id: string
  name: string
  /** Modules in the section. */
  total: number
  online: number
  offline: number
  /** The section's draw, or what it makes when it has a generator. */
  mw: string
  mwTone?: 'gen'
  /** One bar segment per module: lit when online. */
  segments: boolean[]
  modules: SectionModuleData[]
}

const PowerPanel = ({
  readouts,
  action,
}: {
  readouts: PowerReadouts
  /** The power switch (a button and its confirmation), for writers. */
  action: ReactNode
}) => {
  const { hasOutput } = readouts
  return (
    <div className="ov-power">
      <h3 className="ov-h">Power</h3>
      <div
        className={`pbar${hasOutput ? '' : ' empty'}`}
        role="img"
        aria-label={`Drawing ${readouts.drawMw} of ${readouts.outputMw} MW`}
      >
        {hasOutput && (
          <>
            <i style={{ width: `${readouts.gaugePercent.toFixed(1)}%` }} />
            <span>Δ {readouts.headroomMw}</span>
          </>
        )}
      </div>
      <dl className="kv kv-sm">
        <dt>Power output</dt>
        <dd>{readouts.outputMw} MW</dd>
        <dt>Power draw</dt>
        <dd>{readouts.drawMw} MW</dd>
      </dl>
      {action}
    </div>
  )
}

const FuelPanel = ({ fuel }: { fuel: FuelData }) => {
  // Filled in half-segment steps, rounded up so any fuel at all shows. Round
  // off float error first, so e.g. 0.3 * 20 = 6.000000000000001 stays 6.
  const halves = Math.ceil(
    Math.round(fuel.fraction * FUEL_SEGMENTS * 2 * 1e6) / 1e6,
  )
  return (
    <div className="ov-fuel">
      <h3 className="ov-h">Fuel</h3>
      <div
        className={`segs ${fuel.low ? 'low' : ''}`}
        role="img"
        aria-label={`Fuel ${Math.round(fuel.fraction * 100)} percent`}
      >
        {Array.from({ length: FUEL_SEGMENTS }, (_, i) => (
          <i
            key={i}
            className={
              halves >= (i + 1) * 2 ? 'f' : halves === i * 2 + 1 ? 'h' : ''
            }
          />
        ))}
      </div>
      <div className="fuel-count">
        {fuel.amount}/{fuel.capacity}
        {fuel.unit ? ` ${fuel.unit}` : ''}
      </div>
      <dl className="kv kv-sm">
        <dt>Time remaining</dt>
        <dd>{fuel.timeRemaining}</dd>
        <dt>Settled</dt>
        <dd>{fuel.settledAgo}</dd>
      </dl>
    </div>
  )
}

const SectionRow = ({
  section,
  open,
  onToggle,
}: {
  section: OverviewSectionData
  open: boolean
  onToggle: () => void
}) => (
  <div className={`osec${open ? ' open' : ''}`}>
    <button
      type="button"
      className="osec-h"
      aria-expanded={open}
      onClick={onToggle}
    >
      <span className="osec-t">
        <span className="osec-arrow" aria-hidden="true" />
        <b>{section.name}</b>
        <span>{section.total}</span>
      </span>
      <span className="osec-bar" aria-hidden="true">
        {/* Online segments first, offline last */}
        {[...section.segments]
          .sort((a, b) => Number(b) - Number(a))
          .map((lit, i) => (
            <i key={i} className={lit ? 'f' : ''} />
          ))}
      </span>
      <span className="osec-s">
        <span>
          {(section.online > 0 || section.offline === 0) &&
            `${section.online} online`}
          {section.online > 0 && section.offline > 0 && ' | '}
          {section.offline > 0 && <em>{section.offline} offline</em>}
        </span>
        <span className={section.mwTone === 'gen' ? 'gen' : undefined}>
          {section.mw} MW
        </span>
      </span>
    </button>
    {open && (
      <ul className="osec-mods">
        {section.modules.map((module) => (
          <li key={module.id}>
            <span className="mn">
              <b>{module.name}</b>
              <i>{module.code}</i>
            </span>
            <span className={`mv${module.tone ? ` ${module.tone}` : ''}`}>
              {module.value}
            </span>
          </li>
        ))}
      </ul>
    )}
  </div>
)

/**
 * The Overview tab: power and fuel on the left (with the power switch, for
 * writers, in the `action` slot) and the sections on the right, one open at
 * a time. With no `grid`, a note that there is no power grid.
 */
const OverviewView = ({
  grid,
  sections,
  action,
}: {
  grid: { readouts: PowerReadouts; fuel: FuelData } | null
  sections: OverviewSectionData[]
  action: ReactNode
}) => {
  const [openId, setOpenId] = useState<string | null>(null)

  if (!grid) {
    return <p className="none-note">This Assembly has no power grid.</p>
  }

  return (
    <div className="ov">
      <div className="ov-l">
        <PowerPanel readouts={grid.readouts} action={action} />
        <FuelPanel fuel={grid.fuel} />
      </div>
      <div className="ov-r">
        {sections.length ? (
          sections.map((section) => (
            <SectionRow
              key={section.id}
              section={section}
              open={openId === section.id}
              onToggle={() =>
                setOpenId((current) =>
                  current === section.id ? null : section.id,
                )
              }
            />
          ))
        ) : (
          <p className="none-note">No modules are installed.</p>
        )}
      </div>
    </div>
  )
}

export default OverviewView
