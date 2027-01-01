export type NavigationIconName =
  | 'home'
  | 'search'
  | 'handshake'
  | 'profile'
  | 'events'
  | 'map'
  | 'discover'
  | 'clubs'
  | 'bell'

export default function NavigationIcon({
  name,
  className,
}: {
  name: NavigationIconName
  className?: string
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === 'home' && (
        <>
          <path d="m3 10 9-7 9 7" />
          <path d="M5 9v12h14V9M9 21v-7h6v7" />
        </>
      )}
      {name === 'search' && (
        <>
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.5 4.5" />
        </>
      )}
      {name === 'handshake' && (
        <>
          <path d="m8 12 2.2 2.2a2 2 0 0 0 2.8 0l3-3" />
          <path d="m3 9 4-4 4 2-3 3-3 3-2-4Z" />
          <path d="m21 9-4-4-4 2 3 3 3 3 2-4Z" />
          <path d="m7 15 2 2m1-1 2 2m2-2 2 2" />
        </>
      )}
      {name === 'profile' && (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 21c.7-3.7 3.2-5.5 7-5.5s6.3 1.8 7 5.5" />
        </>
      )}
      {name === 'events' && (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01" />
        </>
      )}
      {name === 'map' && (
        <>
          <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      )}
      {name === 'discover' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="m15.8 8.2-2.1 5.5-5.5 2.1 2.1-5.5 5.5-2.1Z" />
        </>
      )}
      {name === 'clubs' && (
        <>
          <circle cx="9" cy="8" r="3" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M3.5 20c.5-3.3 2.3-5 5.5-5s5 1.7 5.5 5m.5-4c3.5-.2 5.3 1.2 5.5 4" />
        </>
      )}
      {name === 'bell' && (
        <>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </>
      )}
    </svg>
  )
}
