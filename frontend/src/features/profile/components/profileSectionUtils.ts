export type ProfileSection =
  | 'posts'
  | 'vibes'
  | 'moments'
  | 'events'
  | 'clubs'
  | 'followers'
  | 'following'

export type ProfileEventCategory =
  | 'registered'
  | 'attended'
  | 'organized'

export type ProfileClubCategory = 'joined' | 'created'

const sectionKeys: ProfileSection[] = [
  'posts',
  'vibes',
  'moments',
  'events',
  'clubs',
  'followers',
  'following',
]

const eventCategoryKeys: ProfileEventCategory[] = [
  'registered',
  'attended',
  'organized',
]

const clubCategoryKeys: ProfileClubCategory[] = ['joined', 'created']

export function resolveProfileSection(
  value: string | undefined,
): ProfileSection {
  return sectionKeys.includes(value as ProfileSection)
    ? value as ProfileSection
    : 'posts'
}

export function resolveProfileEventCategory(
  value: string | undefined,
): ProfileEventCategory {
  return eventCategoryKeys.includes(value as ProfileEventCategory)
    ? value as ProfileEventCategory
    : 'registered'
}

export function resolveProfileClubCategory(
  value: string | undefined,
): ProfileClubCategory {
  return clubCategoryKeys.includes(value as ProfileClubCategory)
    ? value as ProfileClubCategory
    : 'joined'
}
