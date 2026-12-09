// Build: public/config.js (editable on the server). Dev: /API through the Vite proxy (same-origin, no CORS needed).
const BASE = import.meta.env.DEV ? '/API' : window.APP_CONFIG.API_BASE

// Every backend call goes through here; a {success:false} body becomes a thrown Error(message).
export async function api(method, payload = {}) {
  const get = method === 'GET'
  const res = await fetch(
    `${BASE}/api.php${get ? `?id=${encodeURIComponent(payload.id)}` : ''}`,
    get
      ? { cache: 'no-store' }
      : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
  )
  const body = await res.json().catch(() => ({}))
  if (!body.success) throw new Error(body.message || `Server error (${res.status})`)
  return body.data
}

// { top, recent }: the all-time top `limit` (server-ranked: Total_Laps, then Total_Distance, then
// Average_Speed; ties: lower id) and the last `recent` finishers not in top (duplicate=false), newest
// first, each with their real Rank.
export async function getLeaderboard(limit, recent) {
  const res = await fetch(`${BASE}/leaderboard.php?limit=${limit}&recent=${recent}&duplicate=false`, { cache: 'no-store' })
  const body = await res.json().catch(() => ({}))
  if (res.status === 404 && body.message === 'Data not found') return { top: [], recent: [] } // nobody has finished yet
  if (!body.success) throw new Error(body.message || `Server error (${res.status})`)
  return { top: body.top, recent: body.recent }
}
