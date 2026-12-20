
import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import './PWAController.css'

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed'
    platform: string
  }>
  prompt: () => Promise<void>
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean
}

export default function PWAController() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
  })

  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [isIOS, setIsIOS] = useState(false)
  const [isStandalone, setIsStandalone] = useState(false)
  const [showIOSInstructions, setShowIOSInstructions] = useState(false)

  useEffect(() => {
    const navigatorWithStandalone = navigator as NavigatorWithStandalone

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      navigatorWithStandalone.standalone === true

    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

    setIsStandalone(standalone)
    setIsIOS(ios)

    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setInstallPrompt(null)
      setIsStandalone(true)
      setShowIOSInstructions(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener(
      'beforeinstallprompt',
      handleBeforeInstallPrompt,
    )
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      )
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const handleInstall = async () => {
    if (installPrompt) {
      await installPrompt.prompt()
      const result = await installPrompt.userChoice

      if (result.outcome === 'accepted') {
        setInstallPrompt(null)
      }

      return
    }

    if (isIOS) {
      setShowIOSInstructions((current) => !current)
    }
  }

  const canOfferInstall =
    !isStandalone && (installPrompt !== null || isIOS)

  return (
    <div className="pwa-controller">
      {!isOnline && (
        <div
          className="pwa-notice pwa-notice--offline"
          role="status"
          aria-live="polite"
        >
          <span className="pwa-notice__indicator" />
          <div className="pwa-notice__content">
            <strong>You are offline</strong>
            <span>
              Some BYB features may be unavailable until you reconnect.
            </span>
          </div>
        </div>
      )}

      {isOnline && offlineReady && !needRefresh && (
        <div
          className="pwa-notice pwa-notice--success"
          role="status"
          aria-live="polite"
        >
          <div className="pwa-notice__content">
            <strong>BYB is ready offline</strong>
            <span>The app shell is available on this device.</span>
          </div>

          <button
            type="button"
            className="pwa-notice__dismiss"
            onClick={() => setOfflineReady(false)}
            aria-label="Dismiss offline readiness notice"
          >
            ×
          </button>
        </div>
      )}

      {needRefresh && (
        <div
          className="pwa-notice pwa-notice--update"
          role="alert"
          aria-live="assertive"
        >
          <div className="pwa-notice__content">
            <strong>A new BYB update is available</strong>
            <span>Refresh to use the latest version.</span>
          </div>

          <div className="pwa-notice__actions">
            <button
              type="button"
              className="pwa-button pwa-button--primary"
              onClick={() => void updateServiceWorker(true)}
            >
              Update
            </button>

            <button
              type="button"
              className="pwa-button pwa-button--secondary"
              onClick={() => setNeedRefresh(false)}
            >
              Later
            </button>
          </div>
        </div>
      )}

      {canOfferInstall && !needRefresh && (
        <div className="pwa-install">
          <button
            type="button"
            className="pwa-install__button"
            onClick={() => void handleInstall()}
          >
            Install BYB
          </button>

          {showIOSInstructions && isIOS && (
            <div className="pwa-install__instructions">
              <strong>Install BYB on your iPhone or iPad</strong>
              <ol>
                <li>Open the Share menu in Safari.</li>
                <li>Select "Add to Home Screen".</li>
                <li>Tap "Add" to finish installation.</li>
              </ol>
              <button
                type="button"
                className="pwa-notice__dismiss"
                onClick={() => setShowIOSInstructions(false)}
              >
                Close
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
