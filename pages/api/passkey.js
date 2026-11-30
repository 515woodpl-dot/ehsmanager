import { requireUser } from '../../lib/api-auth'
import { consumeChallenge, finishRegistration, finishUnlock, issueUnlock, lockedOut, passwordMatches, registrationOptions, unlockOptions } from '../../lib/passkeys'

// Studio only: manage the passkeys that guard saved passwords and client files.
//  list              -> your passkeys and whether the lock is on
//  register-options / register-verify  -> add this device (needs unlock when a passkey already exists)
//  unlock-options / unlock-verify      -> prove it is you; returns a 15 minute unlock token
//  remove            -> delete a passkey (needs unlock)
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireUser(req, res)
  if (!auth) return
  const userId = auth.user.id
  const action = String(req.body?.action || '')
  const rows = async () => (await auth.db.from('passkeys').select('id, credential_id, public_key, counter, transports, name, created_at, last_used_at').eq('user_id', userId).order('created_at')).data || []
  const locked = async () => lockedOut(auth.db, userId, req)
  const tell = status => payload => res.status(status).json(payload)

  try {
    if (action === 'list') {
      const list = await rows()
      return res.status(200).json({ locked: list.length > 0, passkeys: list.map(r => ({ id: r.id, name: r.name, created_at: r.created_at, last_used_at: r.last_used_at })) })
    }
    if (action === 'register-options') {
      if (await locked()) return tell(423)({ error: 'Unlock first', code: 'locked' })
      const existing = await rows()
      // The first passkey turns the lock on, so it must come from you, not just from a signed-in device.
      if (!existing.length && !(await passwordMatches(auth.user.email, String(req.body?.password || '')))) return tell(401)({ error: 'That is not your account password.', code: 'password' })
      return res.status(200).json(await registrationOptions({ userId, email: auth.user.email, existing }))
    }
    if (action === 'register-verify') {
      if (await locked()) return tell(423)({ error: 'Unlock first', code: 'locked' })
      const { challenge, ...saved } = await finishRegistration({ userId, response: req.body?.response, token: req.body?.token })
      await consumeChallenge(auth.db, userId, challenge)
      const name = String(req.body?.name || 'Passkey').trim().slice(0, 60) || 'Passkey'
      const { error } = await auth.db.from('passkeys').insert({ user_id: userId, ...saved, name })
      if (error) return tell(error.code === '23505' ? 409 : 500)({ error: error.code === '23505' ? 'That passkey is already added.' : 'Could not save the passkey' })
      return res.status(201).json({ added: true, unlock: issueUnlock(userId) }) // adding one proves it is you
    }
    if (action === 'unlock-options') {
      const list = await rows()
      if (!list.length) return tell(400)({ error: 'No passkey is set up yet' })
      return res.status(200).json(await unlockOptions({ userId, rows: list }))
    }
    if (action === 'unlock-verify') {
      const { row, newCounter, challenge } = await finishUnlock({ userId, response: req.body?.response, token: req.body?.token, rows: await rows() })
      await consumeChallenge(auth.db, userId, challenge)
      await auth.db.from('passkeys').update({ counter: newCounter, last_used_at: new Date().toISOString() }).eq('id', row.id).eq('user_id', userId)
      return res.status(200).json({ unlock: issueUnlock(userId) })
    }
    if (action === 'remove') {
      if (await locked()) return tell(423)({ error: 'Unlock first', code: 'locked' })
      const id = String(req.body?.id || '')
      await auth.db.from('passkeys').delete().eq('id', id).eq('user_id', userId)
      return res.status(200).json({ removed: true })
    }
  } catch (error) {
    console.error('[passkey]', action, error.message)
    return tell(400)({ error: error.message || 'Something went wrong' })
  }
  return tell(400)({ error: 'Unknown action' })
}
