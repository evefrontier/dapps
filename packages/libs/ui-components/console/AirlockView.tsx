/** One airlock card: how full it is and what it holds. */
export interface AirlockData {
  id: string
  name: string
  code: string
  sectionName: string | null
  used: string
  capacity: string
  /** How full it is, 0 to 1. */
  fraction: number
  /** What it holds; empty for an empty airlock. */
  items: { id: string; name: string; quantity: string; volume: string }[]
}

/**
 * The Airlock tab: one block per airlock with its id and section, how full it
 * is in m³ and what it holds, as quantity, name and volume.
 */
const AirlockView = ({ airlocks }: { airlocks: AirlockData[] }) => (
  <div className="secs">
    {airlocks.map((airlock) => (
      <section key={airlock.id} className="sec">
        <div className="sec-head">
          <h3 className="sec-t">{airlock.name}</h3>
          <div className="sec-m">
            <span className="sec-id">
              <span>{airlock.code}</span>
              {airlock.sectionName && <span>{airlock.sectionName}</span>}
            </span>
            <span className="sec-used">
              {airlock.used} / {airlock.capacity} m³
            </span>
          </div>
          <div
            className="meter"
            role="img"
            aria-label={`${airlock.used} of ${airlock.capacity} cubic metres used`}
          >
            <i
              style={{
                width: `${Math.min(100, airlock.fraction * 100).toFixed(1)}%`,
              }}
            />
          </div>
        </div>
        {airlock.items.length ? (
          <ul className="inv-items">
            {airlock.items.map((item) => (
              <li key={item.id}>
                <span className="iq">{item.quantity}</span>
                <span className="in">{item.name}</span>
                <span className="iv">{item.volume}m³</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="none-note">Empty</p>
        )}
      </section>
    ))}
  </div>
)

export default AirlockView
