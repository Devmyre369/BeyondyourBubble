
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import api from '../../services/api'
import './settings.css'

// ─── Types ────────────────────────────────────────────────────────────────────

interface UserSettings {
  theme: 'dark' | 'light' | 'system'
  mute_optional_notifications: boolean
  in_app_notifications: boolean
  email_notifications: boolean
  push_notifications: boolean
  event_updates: boolean
  event_registration_updates: boolean
  event_reminders: boolean
  event_cancellations: boolean
  hub_announcements: boolean
  hub_activity: boolean
  handshake_requests: boolean
  vibe_interactions: boolean
  likes_and_comments: boolean
  byb_announcements: boolean
  profile_visibility: 'everyone' | 'registered' | 'connections'
  discoverable: boolean
  handshake_permission: 'everyone' | 'registered' | 'connections'
  vibe_interaction_permission: 'everyone' | 'registered' | 'connections'
  preferred_city: string
  language: 'en'
  density: 'comfortable' | 'compact'
}

interface ChangePasswordForm {
  current_password: string
  new_password: string
  confirm_password: string
}

// ─── API helpers ──────────────────────────────────────────────────────────────

const settingsApi = {
  get: () =>
    api.get<{ success: boolean; settings: UserSettings }>('/accounts/me/settings/').then((r) => r.data.settings),

  update: (data: Partial<UserSettings>) =>
    api.patch<{ success: boolean; settings: UserSettings }>('/accounts/me/settings/', data).then((r) => r.data.settings),

  changePassword: (data: { current_password: string; new_password: string }) =>
    api.post('/accounts/me/change-password/', data).then((r) => r.data),

  deleteAccount: (password: string) =>
    api
      .post('/accounts/me/delete-account/', { password, confirmation: 'DELETE' })
      .then((r) => r.data),
}

function extractApiError(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === 'object' &&
    'response' in err &&
    err.response &&
    typeof err.response === 'object' &&
    'data' in err.response &&
    err.response.data &&
    typeof err.response.data === 'object'
  ) {
    const data = err.response.data as Record<string, unknown>
    const messages: string[] = []

    for (const value of Object.values(data)) {
      if (Array.isArray(value)) {
        messages.push(...value.filter((v): v is string => typeof v === 'string'))
      } else if (typeof value === 'string') {
        messages.push(value)
      }
    }

    if (messages.length) return messages.join(' ')
  }

  return fallback
}

// ─── Component ────────────────────────────────────────────────────────────────

type Tab = 'preferences' | 'password' | 'danger'

export default function SettingsPage() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  const [tab, setTab] = useState<Tab>('preferences')

  // Preferences state
  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [settingsError, setSettingsError] = useState('')
  const [settingsSuccess, setSettingsSuccess] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)

  // Password state
  const [passwordForm, setPasswordForm] = useState<ChangePasswordForm>({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  // Delete account state
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const deleteInputRef = useRef<HTMLInputElement>(null)

  // ── Load settings ──────────────────────────────────────────────────────────

  useEffect(() => {
    let active = true

    settingsApi
      .get()
      .then((data) => {
        if (active) setSettings(data)
      })
      .catch(() => {
        if (active) setSettingsError('Unable to load your settings.')
      })
      .finally(() => {
        if (active) setLoadingSettings(false)
      })

    return () => {
      active = false
    }
  }, [])

  // ── Save settings ──────────────────────────────────────────────────────────

  const handleSettingsSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (!settings || savingSettings) return

      setSavingSettings(true)
      setSettingsError('')
      setSettingsSuccess('')

      try {
        const updated = await settingsApi.update(settings)
        setSettings(updated)
        setSettingsSuccess('Your preferences have been saved.')
      } catch (err) {
        setSettingsError(extractApiError(err, 'Unable to save your settings.'))
      } finally {
        setSavingSettings(false)
      }
    },
    [settings, savingSettings],
  )

  function updateSetting<K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K],
  ) {
    setSettings((previous) =>
      previous ? { ...previous, [key]: value } : previous,
    )
    setSettingsSuccess('')
  }

  // ── Change password ────────────────────────────────────────────────────────

  const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (savingPassword) return

    setPasswordError('')
    setPasswordSuccess('')

    if (!passwordForm.current_password.trim()) {
      setPasswordError('Enter your current password.')
      return
    }

    if (passwordForm.new_password.length < 8) {
      setPasswordError('New password must be at least 8 characters.')
      return
    }

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError('New passwords do not match.')
      return
    }

    setSavingPassword(true)

    try {
      await settingsApi.changePassword({
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      })

      setPasswordSuccess(
        'Password changed successfully. Please log in again on other devices.',
      )

      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_password: '',
      })
    } catch (err) {
      setPasswordError(
        extractApiError(err, 'Unable to change your password.'),
      )
    } finally {
      setSavingPassword(false)
    }
  }

  // ── Delete account ─────────────────────────────────────────────────────────

  const handleDeleteAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (deletingAccount) return

    setDeleteError('')

    if (!deletePassword.trim()) {
      setDeleteError('Enter your current password to confirm deletion.')
      return
    }

    setDeletingAccount(true)

    try {
      await settingsApi.deleteAccount(deletePassword)
      await logout()
      navigate('/welcome', { replace: true })
    } catch (err) {
      setDeleteError(
        extractApiError(
          err,
          'Unable to delete your account. Check your password and try again.',
        ),
      )
      setDeletingAccount(false)
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <main className="settings-page">
      <header className="settings-header">
        <span className="settings-eyebrow">BEYOND YOUR BUBBLE</span>
        <h1>Settings</h1>
        <p>Manage your preferences, security, and account.</p>
      </header>

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          <button
            type="button"
            className={tab === 'preferences' ? 'active' : ''}
            onClick={() => setTab('preferences')}
          >
            Preferences
          </button>

          <button
            type="button"
            className={tab === 'password' ? 'active' : ''}
            onClick={() => setTab('password')}
          >
            Password
          </button>

          <button
            type="button"
            className={tab === 'danger' ? 'active' : ''}
            onClick={() => setTab('danger')}
          >
            Account
          </button>
        </nav>

        <div className="settings-content">

          {/* ── Preferences ── */}

          {tab === 'preferences' && (
            <>
              {loadingSettings ? (
                <p className="settings-state" role="status">
                  Loading your settings…
                </p>
              ) : settingsError && !settings ? (
                <p className="settings-error" role="alert">
                  {settingsError}
                </p>
              ) : settings ? (
                <form onSubmit={(e) => void handleSettingsSubmit(e)}>
                  {settingsError && (
                    <p className="settings-error" role="alert">
                      {settingsError}
                    </p>
                  )}

                  {settingsSuccess && (
                    <p className="settings-success" role="status">
                      {settingsSuccess}
                    </p>
                  )}

                  {/* Theme */}

                  <section className="settings-section">
                    <h2>Appearance</h2>

                    <label>
                      Theme
                      <select
                        value={settings.theme}
                        onChange={(e) =>
                          updateSetting('theme', e.target.value as UserSettings['theme'])
                        }
                      >
                        <option value="system">System default</option>
                        <option value="light">Light</option>
                        <option value="dark">Dark</option>
                      </select>
                    </label>
                  </section>

                  {/* Privacy */}

                  <section className="settings-section">
                    <h2>Privacy</h2>

                    <label>
                      Profile visibility
                      <select
                        value={settings.profile_visibility}
                        onChange={(e) =>
                          updateSetting(
                            'profile_visibility',
                            e.target.value as UserSettings['profile_visibility'],
                          )
                        }
                      >
                        <option value="everyone">Everyone</option>
                        <option value="registered">Registered BYB users</option>
                        <option value="connections">Approved connections</option>
                      </select>
                    </label>

                    <div className="settings-toggle-group">
                      <label className="settings-toggle">
                        <input
                          type="checkbox"
                          checked={settings.discoverable}
                          onChange={(e) =>
                            updateSetting('discoverable', e.target.checked)
                          }
                        />
                        Discoverable in search
                      </label>

                      <label className="settings-toggle">
                        <input
                          type="checkbox"
                          checked={settings.handshake_requests}
                          onChange={(e) =>
                            updateSetting('handshake_requests', e.target.checked)
                          }
                        />
                        Allow Handshake requests
                      </label>
                    </div>
                  </section>

                  {/* Notifications */}

                  <section className="settings-section">
                    <h2>Notifications</h2>

                    <div className="settings-toggle-group">
                      {(
                        [
                          ['in_app_notifications', 'In-app notifications'],
                          ['email_notifications', 'Email notifications'],
                          ['push_notifications', 'Push notifications'],
                          ['mute_optional_notifications', 'Mute optional notifications'],
                          ['event_updates', 'Event updates'],
                          ['event_registration_updates', 'Event registration updates'],
                          ['event_reminders', 'Event reminders'],
                          ['event_cancellations', 'Event cancellations'],
                          ['hub_announcements', 'Hub announcements'],
                          ['hub_activity', 'Hub activity'],
                          ['handshake_requests', 'Handshake requests'],
                          ['vibe_interactions', 'Vibe interactions'],
                          ['likes_and_comments', 'Likes and comments'],
                          ['byb_announcements', 'BYB announcements'],
                          ['notification_saves', 'Saves on your posts'],
                          ['notification_shares', 'Shares of your posts'],
                          ['notification_follows', 'New followers'],
                          ['notification_revibes', 'Revibes of your posts'],
                          ['notification_handshakes', 'Handshake requests'],
                          ['notification_events', 'Event updates'],
                          ['notification_hubs', 'Hub activity'],
                        ] as [keyof UserSettings, string][]
                      ).map(([key, label]) => (
                        <label key={key} className="settings-toggle">
                          <input
                            type="checkbox"
                            checked={Boolean(settings[key])}
                            onChange={(e) =>
                              updateSetting(key, e.target.checked as UserSettings[typeof key])
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </section>

                  <div className="settings-actions">
                    <button type="submit" disabled={savingSettings}>
                      {savingSettings ? 'Saving…' : 'Save preferences'}
                    </button>
                  </div>
                </form>
              ) : null}
            </>
          )}

          {/* ── Password ── */}

          {tab === 'password' && (
            <form onSubmit={(e) => void handlePasswordSubmit(e)}>
              <section className="settings-section">
                <h2>Change password</h2>
                <p>Choose a strong password of at least 8 characters.</p>

                {passwordError && (
                  <p className="settings-error" role="alert">
                    {passwordError}
                  </p>
                )}

                {passwordSuccess && (
                  <p className="settings-success" role="status">
                    {passwordSuccess}
                  </p>
                )}

                <div className="settings-field-stack">
                  <label>
                    Current password
                    <input
                      type="password"
                      value={passwordForm.current_password}
                      autoComplete="current-password"
                      onChange={(e) =>
                        setPasswordForm((prev) => ({
                          ...prev,
                          current_password: e.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label>
                    New password
                    <input
                      type="password"
                      value={passwordForm.new_password}
                      autoComplete="new-password"
                      minLength={8}
                      onChange={(e) =>
                        setPasswordForm((prev) => ({
                          ...prev,
                          new_password: e.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label>
                    Confirm new password
                    <input
                      type="password"
                      value={passwordForm.confirm_password}
                      autoComplete="new-password"
                      onChange={(e) =>
                        setPasswordForm((prev) => ({
                          ...prev,
                          confirm_password: e.target.value,
                        }))
                      }
                      required
                    />
                  </label>
                </div>
              </section>

              <div className="settings-actions">
                <button type="submit" disabled={savingPassword}>
                  {savingPassword ? 'Changing…' : 'Change password'}
                </button>
              </div>
            </form>
          )}

          {/* ── Danger Zone ── */}

          {tab === 'danger' && (
            <section className="settings-section settings-danger-zone">
              <h2>Delete account</h2>

              <p>
                Permanently delete your BYB account and all associated data.
                This action <strong>cannot be undone</strong>.
              </p>

              {!showDeleteConfirm ? (
                <button
                  type="button"
                  className="settings-delete-trigger"
                  onClick={() => {
                    setShowDeleteConfirm(true)
                    setTimeout(() => deleteInputRef.current?.focus(), 50)
                  }}
                >
                  Delete my account
                </button>
              ) : (
                <form
                  onSubmit={(e) => void handleDeleteAccount(e)}
                  className="settings-delete-form"
                >
                  {deleteError && (
                    <p className="settings-error" role="alert">
                      {deleteError}
                    </p>
                  )}

                  <label>
                    Enter your current password to confirm
                    <input
                      ref={deleteInputRef}
                      type="password"
                      value={deletePassword}
                      autoComplete="current-password"
                      onChange={(e) => setDeletePassword(e.target.value)}
                      required
                    />
                  </label>

                  <div className="settings-delete-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(false)
                        setDeletePassword('')
                        setDeleteError('')
                      }}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className="settings-delete-confirm"
                      disabled={deletingAccount || !deletePassword.trim()}
                    >
                      {deletingAccount
                        ? 'Deleting…'
                        : 'Permanently delete account'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
