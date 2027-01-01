
import api from './api'

export type EventCategory =
  | 'technical'
  | 'cultural'
  | 'academic'
  | 'sports'
  | 'business'
  | 'entertainment'
  | 'social'
  | 'political'
  | 'workshop'
  | 'other'

export type EventFormat = 'offline' | 'online' | 'hybrid'

export type EventStatus =
  | 'draft'
  | 'published'
  | 'cancelled'
  | 'completed'
  | 'archived'

export type EventModerationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'suspended'

export type EventOrganiserKind = 'club' | 'individual' | 'external'
export type EventRegistrationMode = 'internal' | 'external' | 'none'

export type EventReportCategory =
  | 'safety'
  | 'fraud'
  | 'misleading'
  | 'impersonation'
  | 'spam'
  | 'harmful'
  | 'other'

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface EventDiscoveryParams {
  search?: string
  category?: EventCategory
  city?: string
  format?: EventFormat
  date_from?: string
  date_to?: string
  page?: number
  upcoming?: boolean
  hub_id?: string
  hub?: string
}

export interface EventMapParams {
  south: number
  west: number
  north: number
  east: number
  search?: string
  category?: EventCategory
  city?: string
  format?: EventFormat
  date_from?: string
  date_to?: string
  upcoming?: boolean
  hub_id?: string
}

export interface EventMapResponse {
  count: number
  truncated: boolean
  results: Event[]
}

export interface Event {
  id: string
  title: string
  description: string
  category: EventCategory
  cover_image_url: string
  starts_at: string | null
  ends_at: string | null
  format: EventFormat
  venue_name: string
  venue_address: string
  city: string
  venue_latitude: string | null
  venue_longitude: string | null
  online_join_url: string
  online_access_instructions: string
  status: EventStatus
  is_registered: boolean
  organiser_type: EventOrganiserKind
  organiser_kind: EventOrganiserKind
  organising_hub: string | null
  organising_hub_name: string | null
  organising_hub_logo: string | null
  organising_user: string | null
  organising_user_username: string | null
  organising_user_profile_picture: string | null
  created_by_username?: string
  submitted_by_username: string | null
  external_organiser_name: string
  external_organiser_url: string
  official_source_url: string
  submission_source: 'club' | 'individual' | 'community_moment'
  share_submitter_attribution: boolean
  registration_mode: EventRegistrationMode
  external_registration_url: string
  created_at: string
}

export interface EventChoice {
  id: string
  title: string
  starts_at: string | null
  venue_name: string
  city: string
  status: 'published' | 'completed'
}

export interface EventSubmissionRequest {
  hub_id?: string
  organiser_type?: 'individual'
  title: string
  description?: string
  category: EventCategory
  cover_image_url?: string
  starts_at: string
  ends_at: string
  format: EventFormat
  organiser_contact_name: string
  organiser_designation: string
  organiser_phone: string
  organiser_whatsapp?: string
  organiser_email?: string
  organiser_contact_consent: boolean
  venue_name?: string
  venue_address?: string
  city?: string
  venue_latitude?: number | null
  venue_longitude?: number | null
  online_join_url?: string
  online_access_instructions?: string
}

export interface CommunityEventSubmissionRequest {
  title: string
  description?: string
  category: EventCategory
  starts_at: string
  ends_at: string
  format: EventFormat
  venue_name?: string
  venue_address?: string
  city?: string
  venue_latitude?: number | null
  venue_longitude?: number | null
  online_join_url?: string
  external_organiser_name: string
  external_organiser_url?: string
  official_source_url: string
  registration_mode: EventRegistrationMode
  external_registration_url?: string
  share_submitter_attribution: boolean
  caption?: string
  image: File
}

export interface EventUpdateRequest {
  title?: string
  description?: string
  category?: EventCategory
  cover_image_url?: string
  starts_at?: string
  ends_at?: string
  format?: EventFormat
  venue_name?: string
  venue_address?: string
  city?: string
  venue_latitude?: number | null
  venue_longitude?: number | null
  online_join_url?: string
  online_access_instructions?: string
}

export interface ManagedEvent extends Omit<
  Event,
  'created_by_username' | 'is_registered'
> {
  moderation_status: EventModerationStatus
  created_by: string
  created_by_username: string
  reviewed_by: string | null
  reviewed_by_username: string | null
  review_notes: string
  review_category: EventRejectionCategory | ''
  reviewed_at: string | null
  updated_at: string
  cancellation_requested_at?: string | null
  cancellation_request_reason?: string
  moderation_history: EventModerationHistoryItem[]
}

export type EventModerationDecision =
  | 'approve'
  | 'reject'
  | 'changes_requested'
  | 'suspend'
  | 'approve_cancellation'
  | 'restore'

export interface EventModerationHistoryItem {
  id: number
  decision: 'approved' | 'rejected' | EventModerationDecision
  review_notes: string
  review_category: EventRejectionCategory | ''
  reviewed_at: string
  reviewer_username: string | null
}

export interface EventModerationItem {
  id: string
  title: string
  description: string
  category: EventCategory
  cover_image_url: string
  starts_at: string | null
  ends_at: string | null
  format: EventFormat
  venue_name: string
  venue_address: string
  city: string
  venue_latitude: string | null
  venue_longitude: string | null
  online_join_url: string
  online_access_instructions: string
  organiser_type: EventOrganiserKind
  organiser_kind: EventOrganiserKind
  submission_source: 'club' | 'individual' | 'community_moment'
  external_organiser_name: string
  external_organiser_url: string
  official_source_url: string
  registration_mode: EventRegistrationMode
  external_registration_url: string
  share_submitter_attribution: boolean
  community_manager?: string | null
  cancellation_requested_at?: string | null
  cancellation_request_reason?: string
  organising_hub: string | null
  organising_hub_name: string | null
  organising_user: string | null
  organising_user_username: string | null
  created_by: string
  created_by_username: string
  created_at: string
  review_category: EventRejectionCategory | ''
  review_notes: string
  moderation_history: EventModerationHistoryItem[]
}

export type EventRejectionCategory =
  | 'incomplete'
  | 'unverifiable'
  | 'duplicate'
  | 'misleading'
  | 'policy_violation'
  | 'inappropriate'
  | 'other'

export interface EventModerationParams {
  search?: string
  category?: EventCategory
  format?: EventFormat
  city?: string
  hub?: string
  hub_id?: string
  submitted_after?: string
  submitted_before?: string
}

export interface EventModerationReviewRequest {
  decision: EventModerationDecision
  review_notes?: string
  review_category?: EventRejectionCategory
}

export interface EventAttendanceUserIdentity {
  id: string | null
  username: string | null
}

export interface EventAttendanceMetadata {
  id: number
  verification_method: string
  verified_at: string
  verified_by: EventAttendanceUserIdentity | null
}

export interface EventAttendanceRosterItem {
  registration_id: number
  registration_status: string
  attendee: EventAttendanceUserIdentity | null
  is_verified: boolean
  attendance: EventAttendanceMetadata | null
}

export interface EventDuplicateSuggestion {
  id: string
  title: string
  starts_at: string | null
  venue_name: string
  city: string
  official_source_url: string
  exact_source_match: boolean
  exact_registration_match: boolean
}

export interface EventCancellationResponse {
  message: string
  event_id: string
  status?: EventStatus
  moderation_status: EventModerationStatus
  cancellation_requested_at?: string | null
}

export interface EventRegistrationResponse {
  event_id: string
  is_registered: boolean
}

export interface EventModerationReviewResponse {
  message: string
  event_id: string
  status: EventStatus
  moderation_status: EventModerationStatus
  review_notes: string
  review_category: EventRejectionCategory | ''
  reviewed_at: string | null
}

export const eventsApi = {
  getEvents: async (
    params: EventDiscoveryParams = {},
  ): Promise<PaginatedResponse<Event>> => {
    const response = await api.get<PaginatedResponse<Event>>(
      '/events/',
      { params },
    )
    return response.data
  },

  getMapEvents: async (
    params: EventMapParams,
  ): Promise<EventMapResponse> => {
    const response = await api.get<EventMapResponse>(
      '/events/map/',
      { params },
    )
    return response.data
  },

  getMyRegisteredEvents: async (
    page = 1,
  ): Promise<PaginatedResponse<Event>> => {
    const response = await api.get<PaginatedResponse<Event>>(
      '/events/mine/',
      { params: { page } },
    )
    return response.data
  },

  getEvent: async (eventId: string): Promise<Event> => {
    const response = await api.get<Event>(
      `/events/${encodeURIComponent(eventId)}/`,
    )
    return response.data
  },

  registerForEvent: async (eventId: string): Promise<EventRegistrationResponse> => {
    const response = await api.post<EventRegistrationResponse>(
      `/events/${encodeURIComponent(eventId)}/registration/`,
      {},
    )
    return response.data
  },

  cancelRegistration: async (eventId: string): Promise<EventRegistrationResponse> => {
    const response = await api.delete<EventRegistrationResponse>(
      `/events/${encodeURIComponent(eventId)}/registration/`,
    )
    return response.data
  },

  submitEvent: async (
    data: EventSubmissionRequest,
  ): Promise<ManagedEvent> => {
    const response = await api.post<ManagedEvent>(
      '/events/',
      data,
    )
    return response.data
  },

  uploadEventCoverImage: async (
    eventId: string,
    image: File,
  ): Promise<string> => {
    const formData = new FormData()
    formData.append('image', image)

    const response = await api.post<{ cover_image_url: string }>(
      `/events/manage/${encodeURIComponent(eventId)}/cover-image/`,
      formData,
    )
    return response.data.cover_image_url
  },

  getEventChoices: async (): Promise<EventChoice[]> => {
    const response = await api.get<EventChoice[]>(
      '/events/choices/',
    )
    return response.data
  },

  getHubEvents: async (
    hubId: string,
    page = 1,
  ): Promise<PaginatedResponse<ManagedEvent>> => {
    const response = await api.get<PaginatedResponse<ManagedEvent>>(
      `/events/hubs/${encodeURIComponent(hubId)}/`,
      { params: { page } },
    )
    return response.data
  },

  getMyIndividualEvents: async (
    page = 1,
  ): Promise<PaginatedResponse<ManagedEvent>> => {
    const response = await api.get<PaginatedResponse<ManagedEvent>>(
      '/events/manage/mine/',
      { params: { page } },
    )
    return response.data
  },

  getManagedEvent: async (
    eventId: string,
  ): Promise<ManagedEvent> => {
    const response = await api.get<ManagedEvent>(
      `/events/manage/${encodeURIComponent(eventId)}/`,
    )
    return response.data
  },

  updateEvent: async (
    eventId: string,
    data: EventUpdateRequest,
  ): Promise<ManagedEvent> => {
    const response = await api.patch<ManagedEvent>(
      `/events/manage/${encodeURIComponent(eventId)}/`,
      data,
    )
    return response.data
  },

  cancelEvent: async (
    eventId: string,
    reason: string,
  ): Promise<EventCancellationResponse> => {
    const response = await api.post<EventCancellationResponse>(
      `/events/manage/${encodeURIComponent(eventId)}/cancel/`,
      { reason },
    )
    return response.data
  },

  getModerationQueue: async (
    page = 1,
    params: EventModerationParams = {},
  ): Promise<PaginatedResponse<EventModerationItem>> => {
    const response = await api.get<
      PaginatedResponse<EventModerationItem>
    >('/events/moderation/', { params: { page, ...params } })
    return response.data
  },

  reviewEvent: async (
    eventId: string,
    data: EventModerationReviewRequest,
  ): Promise<EventModerationReviewResponse> => {
    const response = await api.post<EventModerationReviewResponse>(
      `/events/moderation/${encodeURIComponent(eventId)}/review/`,
      data,
    )
    return response.data
  },

  reportEvent: async (
    eventId: string,
    data: { category: EventReportCategory; explanation?: string },
  ): Promise<{ id: number; event_id: string; status: string }> => {
    const response = await api.post<{ id: number; event_id: string; status: string }>(
      `/events/${encodeURIComponent(eventId)}/reports/`,
      data,
    )
    return response.data
  },

  createCommunitySubmission: async (
    data: CommunityEventSubmissionRequest,
    idempotencyKey: string,
  ): Promise<{
    event: {
      id: string
      status: EventStatus
      publication_state: string
      moderation_status: EventModerationStatus
    }
    moment: {
      id: string
      event_relationship_kind: 'announcement'
      publicly_visible: boolean
    }
    created: boolean
    message: string
  }> => {
    const formData = new FormData()
    Object.entries(data).forEach(([key, value]) => {
      if (value !== undefined && value !== null && key !== 'image') {
        formData.append(key, String(value))
      }
    })
    formData.append('image', data.image)

    const response = await api.post(
      '/events/community-submissions/',
      formData,
      {
        headers: { 'Idempotency-Key': idempotencyKey },
      },
    )
    return response.data
  },

  resubmitEvent: async (eventId: string) => {
    const response = await api.post(
      `/events/manage/${encodeURIComponent(eventId)}/resubmit/`,
    )
    return response.data as {
      event_id: string
      status: EventStatus
      publication_state: string
      moderation_status: EventModerationStatus
    }
  },

  getEventAttendance: async (
    eventId: string,
    page = 1,
  ): Promise<PaginatedResponse<EventAttendanceRosterItem>> => {
    const response = await api.get<PaginatedResponse<EventAttendanceRosterItem>>(
      `/events/manage/${encodeURIComponent(eventId)}/attendance/`,
      { params: { page } },
    )
    return response.data
  },

  checkInEventAttendee: async (
    eventId: string,
    registrationId: number,
  ): Promise<EventAttendanceMetadata> => {
    const response = await api.post<EventAttendanceMetadata>(
      `/events/manage/${encodeURIComponent(eventId)}/attendance/`,
      { registration_id: registrationId },
    )
    return response.data
  },

  getDuplicateSuggestions: async (
    eventId: string,
  ): Promise<EventDuplicateSuggestion[]> => {
    const response = await api.get<EventDuplicateSuggestion[]>(
      `/events/${encodeURIComponent(eventId)}/duplicates/`,
    )
    return response.data
  },

  linkDuplicateEvent: async (
    eventId: string,
    canonicalEventId: string,
  ): Promise<{ event_id: string; canonical_event_id: string }> => {
    const response = await api.post<{ event_id: string; canonical_event_id: string }>(
      `/events/moderation/${encodeURIComponent(eventId)}/duplicate-link/`,
      { canonical_event_id: canonicalEventId },
    )
    return response.data
  },
}
