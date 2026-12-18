export type RankTier = {
  id: string
  name: string
  minTokens: number
  tagline: string
  /** Badge background */
  bg: string
  /** Badge text */
  ink: string
  /** Accent for the progress bar and glow */
  accent: string
}

/**
 * The REL·FI rank ladder. Lifetime tokens (from every finished game) move a
 * player up. The gaps start friendly and stretch out, so the top ranks are
 * something to chase rather than something you trip over in a weekend.
 */
export const RANKS: RankTier[] = [
  {
    id: 'curious',
    name: 'Curious',
    minTokens: 0,
    tagline: 'You just stepped into the game.',
    bg: '#F5EFE0',
    ink: '#101012',
    accent: '#1FC8DC',
  },
  {
    id: 'pattern-scout',
    name: 'Pattern Scout',
    minTokens: 30,
    tagline: 'You spot the shape of a story.',
    bg: '#DDF7FA',
    ink: '#08717D',
    accent: '#1FC8DC',
  },
  {
    id: 'fiction-mapper',
    name: 'Fiction Mapper',
    minTokens: 80,
    tagline: 'You trace the fiction back to its source.',
    bg: '#FFF1A8',
    ink: '#7A4B00',
    accent: '#FFD400',
  },
  {
    id: 'fact-flipper',
    name: 'Fact Flipper',
    minTokens: 160,
    tagline: 'You turn a story over and find the fact.',
    bg: '#FFE3E5',
    ink: '#B3141D',
    accent: '#E5232E',
  },
  {
    id: 'signal-seer',
    name: 'Signal Seer',
    minTokens: 280,
    tagline: 'You hear the truth under the noise.',
    bg: '#E9E2FF',
    ink: '#4B2EBD',
    accent: '#7C5CFF',
  },
  {
    id: 'truth-weaver',
    name: 'Truth Weaver',
    minTokens: 450,
    tagline: 'The table trusts your call.',
    bg: '#DDF5E3',
    ink: '#0B6B3A',
    accent: '#22C55E',
  },
  {
    id: 'grand-seer',
    name: 'Grand Seer',
    minTokens: 700,
    tagline: 'Rooms go quiet when you speak.',
    bg: '#FFE8C7',
    ink: '#8A4B00',
    accent: '#F59E0B',
  },
  {
    id: 'relfi-legend',
    name: 'REL·FI Legend',
    minTokens: 1000,
    tagline: 'The story ends where you stand.',
    bg: '#101012',
    ink: '#FFD400',
    accent: '#FFD400',
  },
]

export type RankProgress = {
  index: number
  current: RankTier
  next: RankTier | null
  /** 0 to 1 toward the next tier */
  progress: number
  /** Tokens still needed for the next tier (0 at the top) */
  toNext: number
  isTop: boolean
}

export function getRank(tokens: number): RankProgress {
  const safe = Number.isFinite(tokens) ? Math.max(0, tokens) : 0
  let index = 0
  for (let i = 0; i < RANKS.length; i++) {
    if (safe >= RANKS[i].minTokens) index = i
  }
  const current = RANKS[index]
  const next = RANKS[index + 1] || null
  if (!next) {
    return { index, current, next: null, progress: 1, toNext: 0, isTop: true }
  }
  const span = next.minTokens - current.minTokens
  const progress = Math.min(1, Math.max(0, (safe - current.minTokens) / span))
  return {
    index,
    current,
    next,
    progress,
    toNext: Math.max(0, next.minTokens - safe),
    isTop: false,
  }
}
