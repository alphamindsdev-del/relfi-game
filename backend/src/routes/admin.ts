import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { AdminOnly } from '../middleware/admin-only'
import { AuthMiddleware } from '../middleware/auth'
import type { Env } from '../index'

/**
 * Account administration.
 *
 * Lets an existing admin promote the rest of the Commons team to game admins
 * from inside the app, so authorisation does not depend on a redeploy or on
 * someone remembering every address. `ADMIN_EMAILS` still auto-promotes on
 * login for the bootstrap accounts.
 */
export const adminRoutes = new Hono<{ Bindings: Env }>()

adminRoutes.use('*', AuthMiddleware, AdminOnly)

adminRoutes.get('/users', async (c) => {
  const search = (c.req.query('q') || '').trim().toLowerCase()
  const statement = search
    ? c.env.DB.prepare(
        `SELECT id, display_name, email, role, created_at FROM users
         WHERE is_guest = 0 AND (lower(display_name) LIKE ? OR lower(coalesce(email, '')) LIKE ?)
         ORDER BY role DESC, created_at ASC LIMIT 200`
      ).bind(`%${search}%`, `%${search}%`)
    : c.env.DB.prepare(
        `SELECT id, display_name, email, role, created_at FROM users
         WHERE is_guest = 0
         ORDER BY role DESC, created_at ASC LIMIT 200`
      )

  const { results } = await statement.all()
  return c.json(results)
})

const roleSchema = z.object({ role: z.enum(['player', 'admin']) })

adminRoutes.patch('/users/:id/role', zValidator('json', roleSchema), async (c) => {
  const { role } = c.req.valid('json')
  const id = c.req.param('id')
  const me = c.get('user')

  if (id === me.user_id && role !== 'admin') {
    return c.json(
      { error: 'You cannot remove your own admin access', code: 'FORBIDDEN' },
      400
    )
  }

  const target = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(id).first()
  if (!target) {
    return c.json({ error: 'User not found', code: 'NOT_FOUND' }, 404)
  }

  await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, id).run()

  const { results } = await c.env.DB.prepare(
    'SELECT id, display_name, email, role, created_at FROM users WHERE id = ?'
  ).bind(id).all()

  return c.json(results?.[0] ?? { id, role })
})
