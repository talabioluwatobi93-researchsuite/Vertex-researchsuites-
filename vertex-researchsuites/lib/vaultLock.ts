// Locked Vault helper (step A). Pure addition, nothing imports it yet.
// A session counts as locked only while its vault item is unpaid.

export async function isSessionLocked(
  db: any,
  userId: string,
  sessionId: string
): Promise<boolean> {
  try {
    if (!userId || !sessionId) return false
    const { data, error } = await db
      .from('vault_items')
      .select('id')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .in('status', ['locked', 'expired'])
      .limit(1)
    if (error) return false
    return Array.isArray(data) && data.length > 0
  } catch {
    return false
  }
}

export type LockInfo =
  | { ok: true; locked: false }
  | { ok: true; locked: true; itemId: string }
  | { ok: false }

export async function getLockInfo(
  db: any,
  userId: string,
  sessionId: string
): Promise<LockInfo> {
  try {
    if (!userId || !sessionId) return { ok: false }
    const { data, error } = await db
      .from('vault_items')
      .select('id')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .in('status', ['locked', 'expired'])
      .limit(1)
    if (error) return { ok: false }
    if (Array.isArray(data) && data.length > 0) {
      return { ok: true, locked: true, itemId: String(data[0].id) }
    }
    return { ok: true, locked: false }
  } catch {
    return { ok: false }
  }
}
