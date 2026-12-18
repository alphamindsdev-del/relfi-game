import { describe, expect, it } from 'vitest'
import { computeScores } from './scoring'

const solo = (correct: boolean) =>
  computeScores({
    mode: 'solo',
    isCorrect: { p1: correct },
    decisions: { p1: 'solo' },
    picks: { p1: 'a' },
    allPlayerIds: ['p1'],
  })

describe('computeScores', () => {
  it('gives a solo player 2 tokens for a correct answer', () => {
    expect(solo(true).tokens).toEqual({ p1: 2 })
    expect(solo(false).tokens).toEqual({ p1: 0 })
  })

  it('rewards a seer who convinces a skeptic to pick the same answer, even without follow', () => {
    const result = computeScores({
      mode: 'seer_skeptic',
      isCorrect: { seer: true, ske: true },
      decisions: { ske: 'solo' },
      picks: { seer: 'a', ske: 'a' },
      seerId: 'seer',
      allPlayerIds: ['seer', 'ske'],
    })
    expect(result.tokens.seer).toBe(2)
    expect(result.tokens.ske).toBe(2)
  })

  it('gives a correct seer only 1 token when the skeptic picks another answer', () => {
    const result = computeScores({
      mode: 'seer_skeptic',
      isCorrect: { seer: true, ske: false },
      decisions: { ske: 'solo' },
      picks: { seer: 'a', ske: 'b' },
      seerId: 'seer',
      allPlayerIds: ['seer', 'ske'],
    })
    expect(result.tokens.seer).toBe(1)
    expect(result.tokens.ske).toBe(0)
  })

  it('gives a wrong seer 2 tokens when the skeptic picks the seer answer anyway', () => {
    const result = computeScores({
      mode: 'seer_skeptic',
      isCorrect: { seer: false, ske: false },
      decisions: { ske: 'solo' },
      picks: { seer: 'b', ske: 'b' },
      seerId: 'seer',
      allPlayerIds: ['seer', 'ske'],
    })
    expect(result.tokens.seer).toBe(2)
    expect(result.tokens.ske).toBe(0)
  })

  it('needs a strict majority of skeptics in a party game', () => {
    const base = {
      mode: 'multiplayer_seer' as const,
      decisions: { s1: 'solo' as const, s2: 'solo' as const, s3: 'solo' as const },
      allPlayerIds: ['seer', 's1', 's2', 's3'],
      seerId: 'seer',
    }

    // Only one of three skeptics matches the seer: not convinced.
    const one = computeScores({ ...base, isCorrect: { seer: true }, picks: { seer: 'a', s1: 'a', s2: 'b', s3: 'c' } })
    expect(one.tokens.seer).toBe(1)

    // Two of three skeptics match the seer: majority, so 2 tokens, even if wrong.
    const two = computeScores({ ...base, isCorrect: { seer: false }, picks: { seer: 'a', s1: 'a', s2: 'a', s3: 'c' } })
    expect(two.tokens.seer).toBe(2)
  })

  it('still rewards explicit followers only when the seer is right', () => {
    const right = computeScores({
      mode: 'multiplayer_seer',
      isCorrect: { seer: true, s1: true, s2: true, s3: false },
      decisions: { s1: 'follow', s2: 'follow', s3: 'solo' },
      picks: { seer: 'a', s1: 'a', s2: 'a', s3: 'c' },
      seerId: 'seer',
      allPlayerIds: ['seer', 's1', 's2', 's3'],
    })
    expect(right.tokens).toEqual({ seer: 2, s1: 2, s2: 2, s3: 0 })

    const wrong = computeScores({
      mode: 'multiplayer_seer',
      isCorrect: { seer: false, s1: false, s2: false, s3: false },
      decisions: { s1: 'follow', s2: 'follow', s3: 'solo' },
      picks: { seer: 'a', s1: 'a', s2: 'a', s3: 'c' },
      seerId: 'seer',
      allPlayerIds: ['seer', 's1', 's2', 's3'],
    })
    expect(wrong.tokens).toEqual({ seer: 2, s1: 0, s2: 0, s3: 0 })
  })
})
