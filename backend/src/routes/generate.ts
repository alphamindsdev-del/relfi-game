import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { generateCardsSchema } from '../lib/validation'
import { AdminOnly } from '../middleware/admin-only'
import { AuthMiddleware } from '../middleware/auth'
import { flipPrincipleForCategory } from '../lib/facts'
import type { Env } from '../index'

/**
 * AI statement drafts for the admin deck editor.
 *
 * The admin picks a count and a difficulty, and can narrow the pool to a few
 * patterns or give a topic. The model returns drafts only: nothing is written
 * to the deck until the admin reviews them and presses Add to deck.
 */
export const generateRoutes = new Hono<{ Bindings: Env }>()

generateRoutes.use('*', AuthMiddleware, AdminOnly)

type CategoryRow = {
  id: string
  name: string
  short_code?: string | null
  definition?: string | null
}

type Draft = {
  statement_text: string
  correct_category_id: string
  friction_explanation: string
  clue_content: string
  difficulty: 'easy' | 'medium' | 'hard'
  flip_principle: string
  flip_explanation: string
  audience: 'both' | 'solo' | 'group'
  challenge_type: 'auto' | 'map' | 'flip'
}

const MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.2-3b-instruct',
]

const RESPONSE_SCHEMA = {
  type: 'json_schema',
  json_schema: {
    type: 'object',
    properties: {
      cards: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            statement_text: { type: 'string' },
            correct_category_id: { type: 'string' },
            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
            friction_explanation: { type: 'string' },
            flip_explanation: { type: 'string' },
            clue: { type: 'string' },
          },
          required: [
            'statement_text',
            'correct_category_id',
            'difficulty',
            'friction_explanation',
            'flip_explanation',
            'clue',
          ],
        },
      },
    },
    required: ['cards'],
  },
}

function buildPrompt(
  categories: CategoryRow[],
  count: number,
  difficulty: string,
  topic?: string
) {
  const list = categories
    .map((c) => `- ${c.id} | ${c.short_code || c.name}: ${c.name}. ${c.definition || ''}`.trim())
    .join('\n')

  const level =
    difficulty === 'mixed'
      ? 'Mix the difficulties: about one third easy, one third medium, one third hard.'
      : `Every statement has difficulty "${difficulty}".`

  return `You write statement cards for REL·FI, a social deduction party game about patterns of fiction.

A statement is a line someone says, a rule on a wall, a message, a headline, or a two sentence scene. A table of players must sort it into exactly one pattern.

Patterns. Use only these ids for correct_category_id:
${list}

Writing rules:
- Write like a writer, not a summary. Give one concrete detail: a room, a job, a person, a number, an object.
- 15 to 45 words. One or two sentences. Never a fragment or a slogan.
- A new voice every time: a parent, a manager, a neighbour, a coach, a post online, a wedding speech, a court note.
- Each statement carries exactly one pattern and stands alone.
- Never name the pattern. Never mention the game or the words "pattern", "fiction", "bias".
- Use no dashes inside a sentence. Use commas and full stops.
- ${level}
- easy: the pattern is clear at a glance. medium: one other pattern looks plausible. hard: subtle, needs close reading.
- Spread the statements across the patterns as evenly as the count allows. At most two per pattern.
- Vary every opening. Two cards must not start with the same words.
${topic ? `- Topic to draw from: ${topic}` : '- Draw from everyday life: work, family, money, health, news, friendship, school.'}

friction_explanation: 2 sentences, under 45 words. Point at the move: who is asked to accept what, and what it costs them. Plain words. Do not name the pattern.
flip_explanation: 1 or 2 sentences, under 45 words. Explain how the matching Facts Today principle (F1 Act for Yourself, F2 Relax the Rules, F3 Observe Deeply, F4 Play It Fair, F5 Examine the Proof) flips or corrects the statement. Name the principle.
clue: a hint a Seer can read out. 3 to 8 words. Do not give the answer.

Depth to aim for, from a different set of patterns:
statement: "My father built this shop with his own hands, so I will not hear a word against the way he runs it."
friction: "Loyalty to the man is used to close the question of how he works. The listener must choose between respect and an honest look at the till."
clue: "Who earned the right to be right?"

Return a JSON object with a "cards" array of exactly ${count} objects. No text before or after it.
{"cards":[{"statement_text":"...","correct_category_id":"...","difficulty":"...","friction_explanation":"...","flip_explanation":"...","clue":"..."}]}`
}

function extractRows(text: string): any[] | null {
  const cleaned = text.replace(/```json/gi, '```').replace(/```/g, '').trim()
  const candidates: string[] = []
  const arrayStart = cleaned.indexOf('[')
  const arrayEnd = cleaned.lastIndexOf(']')
  if (arrayStart !== -1 && arrayEnd > arrayStart) candidates.push(cleaned.slice(arrayStart, arrayEnd + 1))
  if (!candidates.length) {
    const objectStart = cleaned.indexOf('{')
    const objectEnd = cleaned.lastIndexOf('}')
    if (objectStart !== -1 && objectEnd > objectStart) {
      candidates.push(cleaned.slice(objectStart, objectEnd + 1))
    }
  }

  for (const candidate of candidates) {
    for (const attempt of [candidate, candidate.replace(/,\s*([\]}])/g, '$1')]) {
      try {
        const parsed = JSON.parse(attempt)
        if (Array.isArray(parsed)) return parsed
        const nested = parsed?.cards || parsed?.statements || parsed?.questions
        if (Array.isArray(nested)) return nested
      } catch {
        // try the next shape
      }
    }
  }
  return null
}

function resolveCategory(value: unknown, categories: CategoryRow[]): string | null {
  if (typeof value !== 'string') return null
  const needle = value.trim().toLowerCase()
  const match = categories.find(
    (c) =>
      c.id.toLowerCase() === needle ||
      (c.name || '').toLowerCase() === needle ||
      (c.short_code || '').toLowerCase() === needle
  )
  return match?.id || null
}

function clean(text: unknown, max: number): string {
  if (typeof text !== 'string') return ''
  return text.replace(/\s+/g, ' ').trim().slice(0, max)
}

generateRoutes.post(
  '/generate-cards',
  zValidator('json', generateCardsSchema),
  async (c) => {
    const { deck_id, count, difficulty, category_ids, topic, audience } = c.req.valid('json')

    const ai = c.env.AI
    if (!ai) {
      return c.json(
        { error: 'AI is not set up on this deployment.', code: 'AI_NOT_CONFIGURED' },
        503
      )
    }

    const deck = await c.env.DB.prepare('SELECT id, title FROM decks WHERE id = ?')
      .bind(deck_id)
      .first<{ id: string; title: string }>()
    if (!deck) return c.json({ error: 'Deck not found', code: 'NOT_FOUND' }, 404)

    const { results: deckCategories } = await c.env.DB.prepare(
      `SELECT c.id, c.name, c.short_code, c.definition FROM categories c
       JOIN deck_categories dc ON c.id = dc.category_id
       WHERE dc.deck_id = ? AND c.is_active = 1
       ORDER BY c.short_code ASC`
    )
      .bind(deck_id)
      .all<CategoryRow>()

    // Older decks were created without linked patterns. Fall back to every
    // active pattern so the admin can still write cards for them.
    let base = deckCategories
    if (base.length < 2) {
      const { results: all } = await c.env.DB.prepare(
        'SELECT id, name, short_code, definition FROM categories WHERE is_active = 1 ORDER BY short_code ASC'
      ).all<CategoryRow>()
      base = all
    }

    const pool = category_ids?.length
      ? base.filter((c) => category_ids.includes(c.id))
      : base

    const categories = pool.length >= 2 ? pool : base
    if (categories.length < 2) {
      return c.json(
        {
          error: 'This deck needs at least two patterns before AI can write statements.',
          code: 'NO_CATEGORIES',
        },
        400
      )
    }

    const prompt = buildPrompt(categories, count, difficulty, topic)

    let raw = ''
    let lastError = ''
    for (const [index, model] of MODELS.entries()) {
      try {
        const res: any = await ai.run(model, {
          messages: [
            {
              role: 'system',
              content: 'You write short, sharp game content. You reply with JSON only.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.9,
          max_tokens: 4096,
          ...(index === 0 ? { response_format: RESPONSE_SCHEMA } : {}),
        })
        const candidate = typeof res === 'string' ? res : res?.response
        if (typeof candidate === 'string' && candidate.trim()) {
          raw = candidate
          break
        }
        if (candidate && typeof candidate === 'object') {
          raw = JSON.stringify(candidate)
          break
        }
        lastError = 'Empty response'
      } catch (e: any) {
        lastError = e?.message || 'AI call failed'
      }
    }

    if (!raw) {
      return c.json(
        { error: `AI could not write statements. ${lastError}`.trim(), code: 'AI_FAILED' },
        502
      )
    }

    const rows = extractRows(raw)
    if (!rows) {
      console.error('generate-cards raw:', raw.slice(0, 1200))
      return c.json(
        { error: 'AI sent an answer in the wrong shape. Try again.', code: 'AI_BAD_OUTPUT' },
        502
      )
    }

    const seen = new Set<string>()
    const drafts: Draft[] = []
    for (const row of rows) {
      const statement = clean(row?.statement_text, 480)
      const correct = resolveCategory(row?.correct_category_id, categories)
      if (statement.length < 20 || !correct || seen.has(statement.toLowerCase())) continue
      seen.add(statement.toLowerCase())
      const fallback: Draft['difficulty'] =
        difficulty === 'mixed' ? 'medium' : (difficulty as Draft['difficulty'])
      const level = ['easy', 'medium', 'hard'].includes(row?.difficulty)
        ? (row.difficulty as Draft['difficulty'])
        : fallback
      const cat = categories.find((x) => x.id === correct)
      drafts.push({
        statement_text: statement,
        correct_category_id: correct,
        friction_explanation: clean(row?.friction_explanation, 480),
        clue_content: clean(row?.clue, 200),
        difficulty: level,
        flip_principle: flipPrincipleForCategory(cat?.short_code, cat?.name),
        flip_explanation: clean(row?.flip_explanation, 480),
        audience: audience || 'both',
        challenge_type: 'auto',
      })
      if (drafts.length === count) break
    }

    if (drafts.length === 0) {
      console.error('generate-cards unusable:', raw.slice(0, 1500))
      return c.json(
        { error: 'AI sent no usable statements. Try again.', code: 'AI_BAD_OUTPUT' },
        502
      )
    }

    return c.json({ success: true, cards: drafts })
  }
)
