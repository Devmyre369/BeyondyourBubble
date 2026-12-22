import axios from 'axios'
import {
  type ChangeEvent,
  type FormEvent,
  type SyntheticEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

import {
  hubsApi,
  type HubCreateRequest,
  type HubDetail,
} from '../../services/hubsApi'
import './hub-create-modal.css'

type HubCreateField = Exclude<keyof HubCreateRequest, 'hub_type'>
type FieldErrors = Partial<Record<HubCreateField, string>>
type HubImageField = 'logo' | 'cover_image'

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const IMAGE_MAX_SIZE: Record<HubImageField, number> = {
  logo: 5 * 1024 * 1024,
  cover_image: 10 * 1024 * 1024,
}

interface HubCreateFormValues {
  name: string
  short_description: string
  description: string
  city: string
  college_or_parent_organisation: string
  website: string
  contact_email: string
}

interface HubCreateModalProps {
  onClose: () => void
  onCreated: (hub: HubDetail) => void
}

const INITIAL_VALUES: HubCreateFormValues = {
  name: '',
  short_description: '',
  description: '',
  city: '',
  college_or_parent_organisation: '',
  website: '',
  contact_email: '',
}

const FORM_FIELDS: HubCreateField[] = [
  'name',
  'short_description',
  'description',
  'city',
  'college_or_parent_organisation',
  'website',
  'contact_email',
  'logo',
  'cover_image',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getErrorText(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value.map(getErrorText).filter(Boolean).join(' ')
  }
  return ''
}

function isHubCreateField(value: string): value is HubCreateField {
  return FORM_FIELDS.some((field) => field === value)
}

function getRequestError(error: unknown): {
  fieldErrors: FieldErrors
  generalError: string
} {
  if (!axios.isAxiosError(error)) {
    return {
      fieldErrors: {},
      generalError: 'Something went wrong while creating this Club. Please try again.',
    }
  }

  if (!error.response) {
    return {
      fieldErrors: {},
      generalError: 'Unable to reach BYB. Check your connection and try again.',
    }
  }

  if (error.response.status >= 500) {
    return {
      fieldErrors: {},
      generalError: 'BYB could not create this Club right now. Please try again.',
    }
  }

  const fieldErrors: FieldErrors = {}
  let generalError = ''
  const responseData: unknown = error.response.data

  if (isRecord(responseData)) {
    for (const [field, value] of Object.entries(responseData)) {
      const message = getErrorText(value)
      if (!message) continue

      if (isHubCreateField(field)) {
        fieldErrors[field] = message
      } else {
        generalError = message
      }
    }
  } else {
    generalError = getErrorText(responseData)
  }

  if (!generalError && Object.keys(fieldErrors).length > 0) {
    generalError = 'Please review the highlighted fields.'
  }

  return {
    fieldErrors,
    generalError:
      generalError || 'Unable to create this Club. Please check your details and try again.',
  }
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null

  return (
    <span className="hub-create-field-error" id={id}>
      {message}
    </span>
  )
}

export default function HubCreateModal({
  onClose,
  onCreated,
}: HubCreateModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const logoPreviewRef = useRef('')
  const coverPreviewRef = useRef('')
  const [values, setValues] = useState(INITIAL_VALUES)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState('')
  const [coverPreview, setCoverPreview] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [generalError, setGeneralError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createdHub, setCreatedHub] = useState<HubDetail | null>(null)
  const [failedUploads, setFailedUploads] = useState<HubImageField[]>([])
  const [uploadWarning, setUploadWarning] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    if (!dialog.open) dialog.showModal()
    nameInputRef.current?.focus()

    return () => {
      if (dialog.open) dialog.close()
      document.body.style.overflow = previousBodyOverflow
    }
  }, [])

  useEffect(() => {
    return () => {
      if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current)
      if (coverPreviewRef.current) URL.revokeObjectURL(coverPreviewRef.current)
    }
  }, [])

  const updateField = <K extends keyof HubCreateFormValues>(
    field: K,
    value: HubCreateFormValues[K],
  ) => {
    setValues((previous) => ({ ...previous, [field]: value }))
    setFieldErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
    setGeneralError('')
  }

  const clearImage = (field: HubImageField) => {
    if (field === 'logo') {
      if (logoPreviewRef.current) {
        URL.revokeObjectURL(logoPreviewRef.current)
        logoPreviewRef.current = ''
      }
      setLogoPreview('')
      setLogoFile(null)
    } else {
      if (coverPreviewRef.current) {
        URL.revokeObjectURL(coverPreviewRef.current)
        coverPreviewRef.current = ''
      }
      setCoverPreview('')
      setCoverFile(null)
    }

    setFieldErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
    setFailedUploads((previous) => previous.filter((item) => item !== field))
  }

  const handleImageSelected = (
    field: HubImageField,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || isSubmitting) return

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFieldErrors((previous) => ({
        ...previous,
        [field]: 'Only JPG, PNG, or WEBP images are allowed.',
      }))
      return
    }

    if (file.size > IMAGE_MAX_SIZE[field]) {
      const maxMb = IMAGE_MAX_SIZE[field] / (1024 * 1024)
      setFieldErrors((previous) => ({
        ...previous,
        [field]: `Image size must not exceed ${maxMb} MB.`,
      }))
      return
    }

    const previewUrl = URL.createObjectURL(file)
    if (field === 'logo') {
      if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current)
      logoPreviewRef.current = previewUrl
      setLogoPreview(previewUrl)
      setLogoFile(file)
    } else {
      if (coverPreviewRef.current) URL.revokeObjectURL(coverPreviewRef.current)
      coverPreviewRef.current = previewUrl
      setCoverPreview(previewUrl)
      setCoverFile(file)
    }

    setFieldErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
    setGeneralError('')
  }

  const uploadSelectedImages = async (
    hub: HubDetail,
    fields: HubImageField[],
  ): Promise<{ hub: HubDetail; failed: HubImageField[] }> => {
    let latestHub = hub
    const failed: HubImageField[] = []
    const files: Record<HubImageField, File | null> = {
      logo: logoFile,
      cover_image: coverFile,
    }

    for (const field of fields) {
      const file = files[field]
      if (!file) continue

      try {
        latestHub = await hubsApi.uploadHubImage(latestHub.id, field, file)
      } catch {
        failed.push(field)
      }
    }

    return { hub: latestHub, failed }
  }

  const formatFailedUploadWarning = (failed: HubImageField[]) => {
    const labels = failed.map((field) =>
      field === 'logo' ? 'logo' : 'cover banner',
    )
    return `Your Club was created, but the ${labels.join(' and ')} could not be uploaded. You can retry the upload or continue to your Club.`
  }

  const handleClose = () => {
    if (createdHub) {
      onCreated(createdHub)
      return
    }
    onClose()
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    if (createdHub) {
      setIsSubmitting(true)
      setUploadWarning('')
      const result = await uploadSelectedImages(createdHub, failedUploads)
      setCreatedHub(result.hub)
      setFailedUploads(result.failed)
      setIsSubmitting(false)

      if (result.failed.length === 0) {
        onCreated(result.hub)
      } else {
        setUploadWarning(formatFailedUploadWarning(result.failed))
      }
      return
    }

    if (!values.name.trim()) {
      setFieldErrors({ name: 'Enter a Club name.' })
      setGeneralError('Please complete the required fields.')
      nameInputRef.current?.focus()
      return
    }

    if (!event.currentTarget.reportValidity()) return

    const payload: HubCreateRequest = {
      name: values.name.trim(),
      hub_type: 'college_club',
      short_description: values.short_description.trim(),
      description: values.description.trim(),
      city: values.city.trim(),
      college_or_parent_organisation:
        values.college_or_parent_organisation.trim(),
      website: values.website.trim(),
      contact_email: values.contact_email.trim(),
    }

    setFieldErrors({})
    setGeneralError('')
    setUploadWarning('')
    setIsSubmitting(true)

    try {
      const hub = await hubsApi.createHub(payload)
      const pendingUploads: HubImageField[] = []
      if (logoFile) pendingUploads.push('logo')
      if (coverFile) pendingUploads.push('cover_image')

      if (pendingUploads.length === 0) {
        onCreated(hub)
        return
      }

      const result = await uploadSelectedImages(hub, pendingUploads)
      if (result.failed.length === 0) {
        onCreated(result.hub)
        return
      }

      setCreatedHub(result.hub)
      setFailedUploads(result.failed)
      setUploadWarning(formatFailedUploadWarning(result.failed))
      setIsSubmitting(false)
    } catch (requestError) {
      const result = getRequestError(requestError)
      setFieldErrors(result.fieldErrors)
      setGeneralError(result.generalError)
      setIsSubmitting(false)
    }
  }

  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    if (isSubmitting) {
      event.preventDefault()
      return
    }

    handleClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="hub-create-dialog"
      aria-labelledby="hub-create-title"
      aria-describedby="hub-create-description"
      onCancel={handleCancel}
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          !isSubmitting
        ) {
          handleClose()
        }
      }}
    >
      <div className="hub-create-modal">
        <header className="hub-create-modal-header">
          <div>
            <span className="hub-create-eyebrow">BUILD YOUR SPACE</span>
            <h2 id="hub-create-title">Create a College Club</h2>
            <p id="hub-create-description">
              Give your College Club a public home on BYB.
            </p>
          </div>
          <button
            className="hub-create-close"
            type="button"
            aria-label="Close create Club form"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            ×
          </button>
        </header>

        <form className="hub-create-form" onSubmit={handleSubmit}>
          <div className="hub-create-form-content">
            {generalError && (
              <p className="hub-create-general-error" role="alert">
                {generalError}
              </p>
            )}
            {uploadWarning && (
              <p className="hub-create-general-error" role="status">
                {uploadWarning}
              </p>
            )}

            <div className="hub-create-form-grid">
              <div className="hub-create-field">
                <label htmlFor="hub-create-name">
                  College Club name <span aria-hidden="true">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="hub-create-name"
                  name="name"
                  type="text"
                  maxLength={200}
                  value={values.name}
                  onChange={(event) =>
                    updateField('name', event.currentTarget.value)
                  }
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? 'hub-create-name-error' : undefined
                  }
                  autoComplete="organization"
                  required
                />
                <FieldError
                  id="hub-create-name-error"
                  message={fieldErrors.name}
                />
              </div>

              <div className="hub-create-field hub-create-field-full">
                <label htmlFor="hub-create-short-description">
                  Short description
                </label>
                <input
                  id="hub-create-short-description"
                  name="short_description"
                  type="text"
                  maxLength={300}
                  value={values.short_description}
                  onChange={(event) =>
                    updateField(
                      'short_description',
                      event.currentTarget.value,
                    )
                  }
                  aria-invalid={Boolean(fieldErrors.short_description)}
                  aria-describedby={
                    fieldErrors.short_description
                      ? 'hub-create-short-description-error'
                      : undefined
                  }
                />
                <FieldError
                  id="hub-create-short-description-error"
                  message={fieldErrors.short_description}
                />
              </div>

              <div className="hub-create-field hub-create-field-full">
                <label htmlFor="hub-create-full-description">
                  Full description
                </label>
                <textarea
                  id="hub-create-full-description"
                  name="description"
                  rows={4}
                  value={values.description}
                  onChange={(event) =>
                    updateField('description', event.currentTarget.value)
                  }
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description
                      ? 'hub-create-full-description-error'
                      : undefined
                  }
                />
                <FieldError
                  id="hub-create-full-description-error"
                  message={fieldErrors.description}
                />
              </div>

              <div className="hub-create-field">
                <label htmlFor="hub-create-city">City</label>
                <input
                  id="hub-create-city"
                  name="city"
                  type="text"
                  maxLength={100}
                  value={values.city}
                  onChange={(event) =>
                    updateField('city', event.currentTarget.value)
                  }
                  aria-invalid={Boolean(fieldErrors.city)}
                  aria-describedby={
                    fieldErrors.city ? 'hub-create-city-error' : undefined
                  }
                />
                <FieldError
                  id="hub-create-city-error"
                  message={fieldErrors.city}
                />
              </div>

              <div className="hub-create-field">
                <label htmlFor="hub-create-parent">
                  Parent organisation / college
                </label>
                <input
                  id="hub-create-parent"
                  name="college_or_parent_organisation"
                  type="text"
                  maxLength={200}
                  value={values.college_or_parent_organisation}
                  onChange={(event) =>
                    updateField(
                      'college_or_parent_organisation',
                      event.currentTarget.value,
                    )
                  }
                  aria-invalid={Boolean(
                    fieldErrors.college_or_parent_organisation,
                  )}
                  aria-describedby={
                    fieldErrors.college_or_parent_organisation
                      ? 'hub-create-parent-error'
                      : undefined
                  }
                />
                <FieldError
                  id="hub-create-parent-error"
                  message={fieldErrors.college_or_parent_organisation}
                />
              </div>

              <div className="hub-create-field">
                <label htmlFor="hub-create-website">Website</label>
                <input
                  id="hub-create-website"
                  name="website"
                  type="url"
                  maxLength={500}
                  value={values.website}
                  onChange={(event) =>
                    updateField('website', event.currentTarget.value)
                  }
                  aria-invalid={Boolean(fieldErrors.website)}
                  aria-describedby={
                    fieldErrors.website
                      ? 'hub-create-website-error'
                      : undefined
                  }
                />
                <FieldError
                  id="hub-create-website-error"
                  message={fieldErrors.website}
                />
              </div>

              <div className="hub-create-field">
                <label htmlFor="hub-create-email">Contact email</label>
                <input
                  id="hub-create-email"
                  name="contact_email"
                  type="email"
                  maxLength={254}
                  value={values.contact_email}
                  onChange={(event) =>
                    updateField('contact_email', event.currentTarget.value)
                  }
                  aria-invalid={Boolean(fieldErrors.contact_email)}
                  aria-describedby={
                    fieldErrors.contact_email
                      ? 'hub-create-email-error'
                      : undefined
                  }
                  autoComplete="email"
                />
                <FieldError
                  id="hub-create-email-error"
                  message={fieldErrors.contact_email}
                />
              </div>

              <div className="hub-create-field">
                <span className="hub-create-media-label">Club logo</span>
                <div className="hub-create-media-control">
                  <div className="hub-create-media-preview hub-create-media-preview-logo">
                    {logoPreview ? (
                      <img src={logoPreview} alt="Selected Club logo preview" />
                    ) : (
                      <span className="hub-create-media-empty">No logo</span>
                    )}
                  </div>
                  <div className="hub-create-media-actions">
                    <input
                      ref={logoInputRef}
                      id="hub-create-logo"
                      className="hub-create-file-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Upload Club logo"
                      aria-invalid={Boolean(fieldErrors.logo)}
                      aria-describedby={
                        fieldErrors.logo ? 'hub-create-logo-error' : undefined
                      }
                      onChange={(event) => handleImageSelected('logo', event)}
                      disabled={isSubmitting}
                    />
                    <button
                      className="hub-create-upload-button"
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      disabled={isSubmitting}
                    >
                      {logoPreview ? 'Change logo' : 'Upload logo'}
                    </button>
                    {logoPreview && (
                      <button
                        className="hub-create-remove-image"
                        type="button"
                        onClick={() => clearImage('logo')}
                        disabled={isSubmitting}
                      >
                        Remove
                      </button>
                    )}
                    <small className="hub-create-media-hint">
                      JPG, PNG, or WEBP. Max 5 MB.
                    </small>
                  </div>
                </div>
                <FieldError
                  id="hub-create-logo-error"
                  message={fieldErrors.logo}
                />
              </div>

              <div className="hub-create-field hub-create-field-full">
                <span className="hub-create-media-label">Cover image</span>
                <div className="hub-create-media-control">
                  <div className="hub-create-media-preview hub-create-media-preview-cover">
                    {coverPreview ? (
                      <img
                        src={coverPreview}
                        alt="Selected Club cover preview"
                      />
                    ) : (
                      <span className="hub-create-media-empty">
                        No cover image
                      </span>
                    )}
                  </div>
                  <div className="hub-create-media-actions">
                    <input
                      ref={coverInputRef}
                      id="hub-create-cover"
                      className="hub-create-file-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Upload Club cover image"
                      aria-invalid={Boolean(fieldErrors.cover_image)}
                      aria-describedby={
                        fieldErrors.cover_image
                          ? 'hub-create-cover-error'
                          : undefined
                      }
                      onChange={(event) =>
                        handleImageSelected('cover_image', event)
                      }
                      disabled={isSubmitting}
                    />
                    <button
                      className="hub-create-upload-button"
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={isSubmitting}
                    >
                      {coverPreview ? 'Change cover' : 'Upload cover'}
                    </button>
                    {coverPreview && (
                      <button
                        className="hub-create-remove-image"
                        type="button"
                        onClick={() => clearImage('cover_image')}
                        disabled={isSubmitting}
                      >
                        Remove
                      </button>
                    )}
                    <small className="hub-create-media-hint">
                      JPG, PNG, or WEBP. Max 10 MB.
                    </small>
                  </div>
                </div>
                <FieldError
                  id="hub-create-cover-error"
                  message={fieldErrors.cover_image}
                />
              </div>

            </div>
          </div>

          <footer className="hub-create-modal-footer">
            <button
              className="hub-create-cancel"
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              {createdHub ? 'Continue to Club' : 'Cancel'}
            </button>
            <button
              className="hub-create-submit"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className="hub-create-submit-spinner" aria-hidden="true" />
                  {createdHub ? 'Uploading...' : 'Creating...'}
                </>
              ) : createdHub ? (
                'Retry upload'
              ) : (
                'Create Club'
              )}
            </button>
          </footer>
        </form>
      </div>
    </dialog>
  )
}
