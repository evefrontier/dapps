/**
 * The grid console's small parts: the Creation Builder ornament and the icons. Everything renders inside `.gc` (or
 * `.gc-toast-host`) and is styled by `console.css`.
 */

/** The diamond ornament in the top bar's corner. */
export const Ornament = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path
      d="M8 1.2 14.8 8 8 14.8 1.2 8Z"
      fill="none"
      stroke="#ff4700"
      strokeWidth="1.2"
    />
    <path d="M8 5 11 8 8 11 5 8Z" fill="#ff4700" />
  </svg>
)

/** The cross on a dismiss button. */
export const CloseIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    aria-hidden="true"
  >
    <path d="M2 2l10 10M12 2L2 12" />
  </svg>
)
