export type Mode = 'solo' | 'seer_skeptic' | 'multiplayer_seer'
export type Decision = 'follow' | 'solo'

export interface ScoreResult {
  tokens: Record<string, number>
}

/**
 * Token rules.
 *
 * Solo: 2 tokens for a correct answer.
 *
 * Seer modes: the Seer is playing a game of conviction.
 * - A skeptic counts as convinced when their final pick matches the Seer's
 *   pick, whether they tapped "Follow the Seer" or picked it on their own.
 * - The Seer earns 2 tokens when a strict majority of the other players
 *   picked the Seer's answer, right or wrong. With 1 opponent that means that
 *   opponent; with 3 opponents it means 2 of them.
 * - Otherwise the Seer earns 1 token when the Seer's own answer is correct.
 * - Otherwise the Seer earns 0.
 * - A skeptic who follows the Seer earns 2 tokens when the Seer is correct.
 * - A skeptic who goes their own way earns 2 tokens when their own pick is
 *   correct (including when they happen to match the Seer without following).
 */
export function computeScores(params: {
  mode: Mode
  isCorrect: Record<string, boolean>
  decisions: Record<string, Decision>
  picks?: Record<string, string | undefined>
  seerId?: string
  allPlayerIds: string[]
}): ScoreResult {
  const tokens: Record<string, number> = {}
  for (const pid of params.allPlayerIds) {
    tokens[pid] = 0
  }

  if (params.mode === 'solo') {
    for (const pid of params.allPlayerIds) {
      if (params.isCorrect[pid]) {
        tokens[pid] = 2
      }
    }
    return { tokens }
  }

  // Seer modes: exactly one seer. Every other player is a skeptic.
  const seerId = params.seerId
  if (!seerId) return { tokens }

  const seerCorrect = params.isCorrect[seerId] ?? false
  const picks = params.picks || {}
  const skeptics = params.allPlayerIds.filter((pid) => pid !== seerId)
  const seerPick = picks[seerId]

  const convinced = seerPick
    ? skeptics.filter((pid) => picks[pid] === seerPick).length
    : 0
  const majorityNeeded = Math.floor(skeptics.length / 2) + 1

  if (skeptics.length > 0 && convinced >= majorityNeeded) {
    // Convicted the room on the Seer's pick, even when that pick was wrong.
    tokens[seerId] = 2
  } else if (seerCorrect) {
    // Right, but the table was not sold on it.
    tokens[seerId] = 1
  }

  for (const pid of skeptics) {
    if (params.decisions[pid] === 'follow') {
      // Followed the Seer: rewarded only when the Seer was right.
      if (seerCorrect) tokens[pid] = 2
    } else if (params.isCorrect[pid]) {
      // Went solo and got it right.
      tokens[pid] = 2
    }
  }

  return { tokens }
}
