export type ProfileSection =
  | 'posts'
  | 'vibes'
  | 'moments'
  | 'events'
  | 'followers'
  | 'following'

export type ProfileEventCategory =
  | 'registered'
  | 'attended'
  | 'organized'

const sectionKeys: ProfileSection[] = [
  'posts',
  'vibes',
  'moments',
  'events',
  'followers',
  'following',
]

const eventCategoryKeys: ProfileEventCategory[] = [
  'registered',
  'attended',
  'organized',
]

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
