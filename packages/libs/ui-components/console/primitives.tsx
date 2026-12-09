/**
 * The grid console's small parts: the icons. Everything renders inside `.gc` (or
 * `.gc-toast-host`) and is styled by `console.css`.
 */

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
