/**
 * A full-page error in the grid console's look: a red banner in the console
 * frame. For an error boundary's fallback, so it needs nothing but
 * `console.css`.
 */
const ErrorNotice = ({
  title = 'Something went wrong',
  message,
}: {
  title?: string
  message: string
}) => (
  <div className="gc-page">
    <div className="gc">
      <div className="note">
        <p className="banner red" role="alert">
          <b>{title}</b>
          {message}
        </p>
      </div>
    </div>
  </div>
)

export default ErrorNotice
