
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import api from '../../services/api'
import profileApi, {
  type ProfileVisibility,
} from '../../services/profileApi'
import BackButton from '../../components/navigation/BackButton'
import './settings.css'

type ThemeMode = 'dark' | 'light' | 'system'
type Density = 'comfortable' | 'compact'
type Permission = 'everyone' | 'registered' | 'connections'

interface UserSettings {
  theme: ThemeMode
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
  discoverable: boolean
  handshake_permission: Permission
  vibe_interaction_permission: Permission
  preferred_city: string
  language: 'en'
  density: Density
}

interface ChangePasswordForm {
  current_password: string
  new_password: string
  confirm_password: string
}

type SettingsSection =
  | 'general'
  | 'notifications'
  | 'privacy'
  | 'interactions'
  | 'security'
  | 'account'
  | 'danger'

const settingsApi = {
  get: async (): Promise<UserSettings> => {
    const response = await api.get<{
      success: boolean
      settings: UserSettings
    }>('/accounts/me/settings/')

    return response.data.settings
  },

  update: async (
    data: Partial<UserSettings>,
  ): Promise<UserSettings> => {
    const response = await api.patch<{
      success: boolean
      settings: UserSettings
    }>('/accounts/me/settings/', data)

    return response.data.settings
  },

  changePassword: (data: ChangePasswordForm) =>
    api.post('/accounts/me/change-password/', data),

  deleteAccount: (password: string) =>
    api.post('/accounts/me/delete-account/', {
      password,
      confirmation: 'DELETE',
    }),
}

function extractApiError(
  err: unknown,
  fallback: string,
): string {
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
        messages.push(
          ...value.filter(
            (item): item is string => typeof item === 'string',
          ),
        )
      } else if (typeof value === 'string') {
        messages.push(value)
      }
    }

    if (messages.length) return messages.join(' ')
  }

  return fallback
}

const sections: {
  id: SettingsSection
  label: string
  description: string
}[] = [
  {
    id: 'general',
    label: 'General',
    description: 'Appearance and regional preferences',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Choose what updates reach you',
  },
  {
    id: 'privacy',
    label: 'Privacy',
    description: 'Control profile visibility and discovery',
  },
  {
    id: 'interactions',
    label: 'Interactions',
    description: 'Manage who can contact you',
  },
  {
    id: 'security',
    label: 'Security',
    description: 'Manage your password',
  },
  {
    id: 'account',
    label: 'Account',
    description: 'Your account information and session',
  },
  {
    id: 'danger',
    label: 'Danger zone',
    description: 'Permanently remove your account',
  },
]

const notificationOptions: {
  key: keyof UserSettings
  label: string
  description: string
}[] = [
  {
    key: 'in_app_notifications',
    label: 'In-app notifications',
    description: 'Receive updates inside BYB.',
  },
  {
    key: 'email_notifications',
    label: 'Email notifications',
    description: 'Receive supported notifications by email.',
  },
  {
    key: 'push_notifications',
    label: 'Push notifications',
    description: 'Enable push notification preferences.',
  },
  {
    key: 'mute_optional_notifications',
    label: 'Mute optional notifications',
    description: 'Mute non-essential notification categories.',
  },
  {
    key: 'event_updates',
    label: 'Event updates',
    description: 'Updates about events you follow.',
  },
  {
    key: 'event_registration_updates',
    label: 'Registration updates',
    description: 'Changes to event registrations.',
  },
  {
    key: 'event_reminders',
    label: 'Event reminders',
    description: 'Reminders about upcoming events.',
  },
  {
    key: 'event_cancellations',
    label: 'Event cancellations',
    description: 'When an event is cancelled.',
  },
  {
    key: 'hub_announcements',
    label: 'Club announcements',
    description: 'Announcements from organisations and communities.',
  },
  {
    key: 'hub_activity',
    label: 'Club activity',
    description: 'Updates about community activity.',
  },
  {
    key: 'handshake_requests',
    label: 'Handshake requests',
    description: 'When someone sends you a Handshake request.',
  },
  {
    key: 'vibe_interactions',
    label: 'Vibe interactions',
    description: 'Interactions with your Vibes.',
  },
  {
    key: 'likes_and_comments',
    label: 'Likes and comments',
    description: 'Reactions and comments on your content.',
  },
  {
    key: 'byb_announcements',
    label: 'BYB announcements',
    description: 'Important platform announcements.',
  },
]

function SettingsToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="settings-toggle">
      <span className="settings-toggle-copy">
        <span className="settings-toggle-label">{label}</span>
        <span className="settings-toggle-description">
          {description}
        </span>
      </span>

      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />

      <span className="settings-switch" aria-hidden="true" />
    </label>
  )
}

export default function SettingsPage() {
  const navigate = useNavigate()
  const { user, profile, setProfile, logout } = useAuth()
  const { setTheme } = useTheme()

  const [activeSection, setActiveSection] =
    useState<SettingsSection>('general')

  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [loadingSettings, setLoadingSettings] = useState(true)
  const [settingsError, setSettingsError] = useState('')
  const [settingsSuccess, setSettingsSuccess] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)

  const [visibility, setVisibility] =
    useState<ProfileVisibility>(() => profile?.visibility ?? 'public')
  

  const [passwordForm, setPasswordForm] =
    useState<ChangePasswordForm>({
      current_password: '',
      new_password: '',
      confirm_password: '',
    })

  const [passwordError, setPasswordError] = useState('')
  const [passwordSuccess, setPasswordSuccess] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const deleteInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true

    settingsApi
      .get()
      .then((data) => {
        if (!active) return

        setSettings(data)
        setTheme(data.theme)
      })
      .catch((error: unknown) => {
        if (active) {
          setSettingsError(
            extractApiError(error, 'Unable to load your settings.'),
          )
        }
      })
      .finally(() => {
        if (active) setLoadingSettings(false)
      })

    return () => {
      active = false
    }
  }, [setTheme])

  function updateSetting<K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K],
  ) {
    setSettings((previous) =>
      previous ? { ...previous, [key]: value } : previous,
    )

    setSettingsSuccess('')
    setSettingsError('')

    if (key === 'theme') {
      setTheme(value as ThemeMode)
    }
  }

  async function saveSettings(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!settings || savingSettings) return

    setSavingSettings(true)
    setSettingsError('')
    setSettingsSuccess('')

    try {
      let payload: Partial<UserSettings>

      switch (activeSection) {
        case 'general':
          payload = {
            theme: settings.theme,
            preferred_city: settings.preferred_city,
            density: settings.density,
          }
          break

        case 'notifications':
          payload = Object.fromEntries(
            notificationOptions.map(({ key }) => [
              key,
              settings[key],
            ]),
          ) as Partial<UserSettings>
          break

        case 'privacy':
          payload = {
            discoverable: settings.discoverable,
          }
          break

        case 'interactions':
          payload = {
            handshake_permission: settings.handshake_permission,
            vibe_interaction_permission:
              settings.vibe_interaction_permission,
          }
          break

        default:
          return
      }

      const updated = await settingsApi.update(payload)
      setSettings(updated)

      if (activeSection === 'privacy') {
        if (!profile) {
          throw new Error('Your profile has not loaded yet.')
        }

        const updatedProfile = await profileApi.updateProfile({
          visibility,
        })

        setProfile(updatedProfile)
      }

      setSettingsSuccess('Your changes have been saved.')
    } catch (error) {
      setSettingsError(
        extractApiError(error, 'Unable to save your changes.'),
      )
    } finally {
      setSavingSettings(false)
    }
  }

  async function handlePasswordSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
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

    if (
      passwordForm.new_password !== passwordForm.confirm_password
    ) {
      setPasswordError('New passwords do not match.')
      return
    }

    setSavingPassword(true)

    try {
      await settingsApi.changePassword(passwordForm)

      setPasswordSuccess(
        'Password changed successfully. Other devices will need to log in again.',
      )

      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_password: '',
      })
    } catch (error) {
      setPasswordError(
        extractApiError(error, 'Unable to change your password.'),
      )
    } finally {
      setSavingPassword(false)
    }
  }

  async function handleDeleteAccount(
    event: FormEvent<HTMLFormElement>,
  ) {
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
    } catch (error) {
      setDeleteError(
        extractApiError(
          error,
          'Unable to delete your account. Check your password and try again.',
        ),
      )
      setDeletingAccount(false)
    }
  }

  async function handleSignOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  function renderPermissionSelect(
    label: string,
    description: string,
    value: Permission,
    onChange: (value: Permission) => void,
  ) {
    return (
      <label className="settings-field">
        <span className="settings-field-copy">
          <span className="settings-field-label">{label}</span>
          <span className="settings-field-description">
            {description}
          </span>
        </span>

        <select
          value={value}
          onChange={(event) =>
            onChange(event.target.value as Permission)
          }
        >
          <option value="everyone">Everyone</option>
          <option value="registered">Registered BYB users</option>
          <option value="connections">Approved connections</option>
        </select>
      </label>
    )
  }

  const activeDescription = sections.find(
    (section) => section.id === activeSection,
  )?.description

  return (
    <main className="settings-page">
      <header className="settings-header">
        <div className="settings-header-main">
          <BackButton fallbackTo="/profile" />
          <div>
            <span className="settings-eyebrow">
              BEYOND YOUR BUBBLE
            </span>
            <h1>Settings</h1>
            <p>Manage your preferences, privacy, and account security.</p>
          </div>
        </div>
      </header>

      <div className="settings-layout">
        <nav
          className="settings-nav"
          aria-label="Settings sections"
        >
          <span className="settings-nav-heading">YOUR SETTINGS</span>

          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className={[
                'settings-nav-item',
                activeSection === section.id ? 'active' : '',
                section.id === 'danger' ? 'danger-link' : '',
              ].join(' ')}
              aria-current={
                activeSection === section.id ? 'page' : undefined
              }
              onClick={() => {
                setActiveSection(section.id)
                setSettingsError('')
                setSettingsSuccess('')
              }}
            >
              <span>{section.label}</span>
              <span className="settings-nav-arrow" aria-hidden="true">
                →
              </span>
            </button>
          ))}
        </nav>

        <div className="settings-content">
          <header className="settings-content-header">
            <div>
              <span className="settings-eyebrow">
                ACCOUNT PREFERENCES
              </span>
              <h2>
                {sections.find(
                  (section) => section.id === activeSection,
                )?.label}
              </h2>
              <p>{activeDescription}</p>
            </div>
          </header>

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

          {(activeSection === 'general' ||
            activeSection === 'notifications' ||
            activeSection === 'privacy' ||
            activeSection === 'interactions') && (
            loadingSettings ? (
              <p className="settings-state" role="status">
                Loading your settings...
              </p>
            ) : settings ? (
              <form onSubmit={(event) => void saveSettings(event)}>
                {activeSection === 'general' && (
                  <section className="settings-panel">
                    <div className="settings-panel-heading">
                      <h3>Appearance</h3>
                      <p>Make BYB feel comfortable to use.</p>
                    </div>

                    <label className="settings-field">
                      <span className="settings-field-copy">
                        <span className="settings-field-label">
                          Colour theme
                        </span>
                        <span className="settings-field-description">
                          Choose how BYB looks on this device.
                        </span>
                      </span>

                      <select
                        value={settings.theme}
                        onChange={(event) =>
                          updateSetting(
                            'theme',
                            event.target.value as ThemeMode,
                          )
                        }
                      >
                        <option value="system">System default</option>
                        <option value="dark">Dark</option>
                        <option value="light">Light</option>
                      </select>
                    </label>

                    <label className="settings-field">
                      <span className="settings-field-copy">
                        <span className="settings-field-label">
                          Display density
                        </span>
                        <span className="settings-field-description">
                          Choose the spacing used across supported interfaces.
                        </span>
                      </span>

                      <select
                        value={settings.density}
                        onChange={(event) =>
                          updateSetting(
                            'density',
                            event.target.value as Density,
                          )
                        }
                      >
                        <option value="comfortable">Comfortable</option>
                        <option value="compact">Compact</option>
                      </select>
                    </label>

                    <label className="settings-field">
                      <span className="settings-field-copy">
                        <span className="settings-field-label">
                          Preferred city
                        </span>
                        <span className="settings-field-description">
                          Your preferred city for relevant local experiences.
                        </span>
                      </span>

                      <input
                        type="text"
                        value={settings.preferred_city}
                        maxLength={100}
                        placeholder="Enter your city"
                        onChange={(event) =>
                          updateSetting(
                            'preferred_city',
                            event.target.value,
                          )
                        }
                      />
                    </label>

                    <div className="settings-note">
                      Language is currently English on BYB.
                    </div>
                  </section>
                )}

                {activeSection === 'notifications' && (
                  <section className="settings-panel">
                    <div className="settings-panel-heading">
                      <h3>Notification preferences</h3>
                      <p>
                        Select the updates you want to receive.
                      </p>
                    </div>

                    <div className="settings-toggle-list">
                      {notificationOptions.map((option) => (
                        <SettingsToggle
                          key={option.key}
                          label={option.label}
                          description={option.description}
                          checked={Boolean(settings[option.key])}
                          onChange={(checked) =>
                            updateSetting(option.key, checked)
                          }
                        />
                      ))}
                    </div>
                  </section>
                )}

                {activeSection === 'privacy' && (
                  <section className="settings-panel">
                    <div className="settings-panel-heading">
                      <h3>Profile visibility</h3>
                      <p>
                        Control whether other people can view your profile.
                      </p>
                    </div>

                    <label className="settings-field">
                      <span className="settings-field-copy">
                        <span className="settings-field-label">
                          Profile visibility
                        </span>
                        <span className="settings-field-description">
                          Private profiles are restricted by the profile access rules.
                        </span>
                      </span>

                      <select
                        value={visibility}
                        onChange={(event) =>
                          setVisibility(
                            event.target.value as ProfileVisibility,
                          )
                        }
                      >
                        <option value="public">Public</option>
                        <option value="private">Private</option>
                      </select>
                    </label>

                    <div className="settings-divider" />

                    <SettingsToggle
                      label="Discoverable in search"
                      description="Allow people to find your profile through BYB search."
                      checked={settings.discoverable}
                      onChange={(checked) =>
                        updateSetting('discoverable', checked)
                      }
                    />
                  </section>
                )}

                {activeSection === 'interactions' && (
                  <section className="settings-panel">
                    <div className="settings-panel-heading">
                      <h3>Interaction permissions</h3>
                      <p>
                        Choose who can initiate interactions with you.
                      </p>
                    </div>

                    {renderPermissionSelect(
                      'Handshake requests',
                      'Who can send you a Handshake request?',
                      settings.handshake_permission,
                      (value) =>
                        updateSetting('handshake_permission', value),
                    )}

                    <div className="settings-divider" />

                    {renderPermissionSelect(
                      'Vibe interactions',
                      'Who can interact with your Vibes?',
                      settings.vibe_interaction_permission,
                      (value) =>
                        updateSetting('vibe_interaction_permission', value),
                    )}
                  </section>
                )}

                <div className="settings-actions">
                  <button
                    type="submit"
                    disabled={
                      savingSettings ||
                      (activeSection === 'privacy' && !profile)
                    }
                  >
                    {savingSettings ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              </form>
            ) : null
          )}

          {activeSection === 'security' && (
            <form onSubmit={(event) => void handlePasswordSubmit(event)}>
              <section className="settings-panel">
                <div className="settings-panel-heading">
                  <h3>Change password</h3>
                  <p>
                    Use a strong password with at least 8 characters.
                    Other active sessions will be revoked.
                  </p>
                </div>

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
                  <label className="settings-input-field">
                    Current password
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={passwordForm.current_password}
                      onChange={(event) =>
                        setPasswordForm((previous) => ({
                          ...previous,
                          current_password: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label className="settings-input-field">
                    New password
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={passwordForm.new_password}
                      onChange={(event) =>
                        setPasswordForm((previous) => ({
                          ...previous,
                          new_password: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>

                  <label className="settings-input-field">
                    Confirm new password
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={passwordForm.confirm_password}
                      onChange={(event) =>
                        setPasswordForm((previous) => ({
                          ...previous,
                          confirm_password: event.target.value,
                        }))
                      }
                      required
                    />
                  </label>
                </div>
              </section>

              <div className="settings-actions">
                <button type="submit" disabled={savingPassword}>
                  {savingPassword ? 'Changing...' : 'Change password'}
                </button>
              </div>
            </form>
          )}

          {activeSection === 'account' && (
            <section className="settings-panel">
              <div className="settings-panel-heading">
                <h3>Account information</h3>
                <p>Your BYB identity and current session.</p>
              </div>

              <div className="settings-account-details">
                <div className="settings-account-row">
                  <span>Username</span>
                  <strong>{user?.username || 'Unavailable'}</strong>
                </div>

                <div className="settings-account-row">
                  <span>Email address</span>
                  <strong>{user?.email || 'Unavailable'}</strong>
                </div>

                <div className="settings-account-row">
                  <span>Email verification</span>
                  <strong
                    className={
                      user?.email_verified
                        ? 'settings-status-verified'
                        : 'settings-status-unverified'
                    }
                  >
                    {user?.email_verified ? 'Verified' : 'Not verified'}
                  </strong>
                </div>

                <div className="settings-account-row">
                  <span>Profile name</span>
                  <strong>
                    {[profile?.first_name, profile?.last_name]
                      .filter(Boolean)
                      .join(' ') || 'Not set'}
                  </strong>
                </div>
              </div>

              <div className="settings-divider" />

              <div className="settings-panel-heading">
                <h3>Sign out</h3>
                <p>
                  Sign out of BYB on this device. You can log in again anytime.
                </p>
              </div>

              <button
                type="button"
                className="settings-secondary-button"
                onClick={() => void handleSignOut()}
              >
                Sign out
              </button>
            </section>
          )}

          {activeSection === 'danger' && (
            <section className="settings-panel settings-danger-zone">
              <div className="settings-panel-heading">
                <span className="settings-danger-label">
                  IRREVERSIBLE ACTION
                </span>
                <h3>Delete account</h3>
                <p>
                  Permanently delete your BYB account and associated data.
                  This action cannot be undone.
                </p>
              </div>

              {!showDeleteConfirm ? (
                <button
                  type="button"
                  className="settings-delete-trigger"
                  onClick={() => {
                    setShowDeleteConfirm(true)
                    window.requestAnimationFrame(() =>
                      deleteInputRef.current?.focus(),
                    )
                  }}
                >
                  Delete my account
                </button>
              ) : (
                <form
                  className="settings-delete-form"
                  onSubmit={(event) => void handleDeleteAccount(event)}
                >
                  {deleteError && (
                    <p className="settings-error" role="alert">
                      {deleteError}
                    </p>
                  )}

                  <label className="settings-input-field">
                    Enter your current password to confirm
                    <input
                      ref={deleteInputRef}
                      type="password"
                      autoComplete="current-password"
                      value={deletePassword}
                      onChange={(event) =>
                        setDeletePassword(event.target.value)
                      }
                      required
                    />
                  </label>

                  <div className="settings-delete-actions">
                    <button
                      type="button"
                      className="settings-secondary-button"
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
                        ? 'Deleting...'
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
