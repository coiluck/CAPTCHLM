import { Hono } from 'hono'

export { ChallengeSession } from './do/ChallengeSession'

const app = new Hono<{ Bindings: Env }>()

app.post('/api/challenges', async c => {
  const body = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object' || !('type' in body)
    || (body.type !== 'tracing' && body.type !== 'anamorphosis' && body.type !== 'net')) {
    return c.json({ error: 'invalid' }, 400)
  }

  const sessions = c.executionCtx.exports.ChallengeSession
  const id = sessions.newUniqueId()
  const challenge = await sessions.get(id).issue(body.type)
  return c.json({ challengeId: id.toString(), ...challenge })
})

app.post('/api/challenges/:id/verify', async c => {
  const sessions = c.executionCtx.exports.ChallengeSession
  let id: DurableObjectId
  try {
    id = sessions.idFromString(c.req.param('id'))
  } catch {
    return c.json({ error: 'invalid' }, 400)
  }

  const answer = await c.req.json().catch(() => null)
  const result = await sessions.get(id).verify(answer)
  if (result === 'invalid') return c.json({ error: result }, 400)
  if (result === 'expired') return c.json({ error: result }, 410)
  if (result === 'closed') return c.json({ error: result }, 409)
  return c.json(result)
})

export default app
