import type { To } from 'react-router-dom'
import { useNavigationHistory } from '../../context/NavigationHistoryContext'
import './back-button.css'

interface BackButtonProps {
  fallbackTo: To
  className?: string
}

export default function BackButton({
  fallbackTo,
  className,
}: BackButtonProps) {
  const { goBack } = useNavigationHistory()
  const buttonClassName = className
    ? `byb-back-button ${className}`
    : 'byb-back-button'

  return (
    <button
      type="button"
      className={buttonClassName}
      aria-label="Go back"
      onClick={() => goBack(fallbackTo)}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M19 12H5m0 0 7-7m-7 7 7 7" />
      </svg>
    </button>
  )
}
