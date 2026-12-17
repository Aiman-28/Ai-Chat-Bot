// Helpers that read the Laravel responses (shapes vary: [], {data:[]}, {data:{data:[]}} ...)
// Same logic as the previous working frontend (ai-chat v14).
export const toList = (res) => {
  if (Array.isArray(res)) return res
  for (const c of [res?.data, res?.data?.data, res?.chats, res?.projects, res?.messages, res?.data?.chats, res?.data?.projects, res?.data?.messages, res?.items]) if (Array.isArray(c)) return c
  // deeper shapes, e.g. { data: { chats: { data: [...] } } } (Laravel paginator inside a key)
  return deepList(res) || []
}
// first array (max 5 levels deep) whose items are objects with an id
export function deepList(o, d = 0) {
  if (!o || typeof o !== 'object' || d > 5) return null
  if (Array.isArray(o)) return o.length === 0 || (o[0] && typeof o[0] === 'object' && 'id' in o[0]) ? o : null
  for (const k of ['data', 'chats', 'projects', 'messages', 'items', 'list', 'records', 'result']) { const r = deepList(o[k], d + 1); if (r) return r }
  for (const [k, v] of Object.entries(o)) { if (k === 'user' || k === 'links' || k === 'meta') continue; const r = deepList(v, d + 1); if (r) return r }
  return null
}
// true when the server says there is another page (last_page, next_page_url or links.next)
export const hasMore = (res, page) => {
  const lp = deepFind(res, 'last_page'); if (lp != null) return page < Number(lp)
  const nx = deepFind(res, 'next_page_url') ?? res?.links?.next ?? res?.meta?.next ?? res?.data?.links?.next
  return !!nx
}
export const lastPage = (res) => Number(res?.meta?.last_page ?? res?.data?.last_page ?? res?.last_page ?? deepFind(res, 'last_page') ?? 1)
function deepFind(o, key, d = 0) { if (!o || typeof o !== 'object' || d > 5) return null; if (key in o) return o[key]; for (const v of Object.values(o)) { const r = deepFind(v, key, d + 1); if (r != null) return r } return null }
export const toItem = (res) => {
  const d = res?.data && !Array.isArray(res.data) && typeof res.data === 'object' ? res.data : res
  return d?.chat || d?.project || d
}
export const findDeep = (obj, test, depth = 0) => {
  if (!obj || typeof obj !== 'object' || depth > 4) return null
  for (const [k, v] of Object.entries(obj)) if (test(k, v)) return v
  for (const [k, v] of Object.entries(obj)) { if (k === 'user') continue; const r = findDeep(v, test, depth + 1); if (r) return r }
  return null
}
const TOKEN_KEYS = ['access_token', 'accessToken', 'token', 'plainTextToken', 'api_token', 'bearer_token', 'jwt']
export const findToken = (res) => {
  for (const name of TOKEN_KEYS) {
    const v = findDeep(res, (k, v) => k === name && typeof v === 'string' && v)
    if (v) return v.replace(/^Bearer\s+/i, '').trim()
  }
  const any = (o, d = 0) => {
    if (!o || typeof o !== 'object' || d > 5) return null
    for (const [k, v] of Object.entries(o)) if (/token/i.test(k) && !/remember|type|expires/i.test(k) && typeof v === 'string' && v.length > 10) return v
    for (const v of Object.values(o)) { const r = any(v, d + 1); if (r) return r }
    return null
  }
  const f = any(res); return f ? f.replace(/^Bearer\s+/i, '').trim() : null
}
export const pickAuth = (res) => ({
  token: findToken(res),
  rememberToken: findDeep(res, (k, v) => k === 'remember_token' && typeof v === 'string' && v) || null,
  user: findDeep(res, (k, v) => k === 'user' && v && typeof v === 'object') || null
})
export const isUserMsg = (m) => m.role === 'user' || m.sender === 'user' || m.is_user === true || m.is_user === 1 || m.type === 'user'
export function replyText(res) {
  const d = res?.data ?? res ?? {}
  const cands = [d.assistant_message, d.assistant, d.reply, d.response, d.answer, d.ai_message, d.message, d.content, res?.reply, res?.response]
  for (const c of cands) {
    if (typeof c === 'string' && c && c !== res?.message) return c
    if (c && typeof c === 'object') { const t = c.content || c.message || c.text || c.response; if (typeof t === 'string' && t) return t }
  }
  const list = Array.isArray(d.messages) ? d.messages : Array.isArray(d) ? d : []
  const last = [...list].reverse().find((m) => !isUserMsg(m))
  return last ? (last.content || last.message || last.text || '') : ''
}
// "meta-llama/llama-3.1-8b-instruct:free" -> "Llama 3.1 8B Instruct"
export function prettyModel(id = '') {
  const UP = { gpt: 'GPT', ai: 'AI', it: 'IT', vl: 'VL', r1: 'R1', v3: 'V3', glm: 'GLM', qwq: 'QwQ', oss: 'OSS', moe: 'MoE' }
  return String(id).split('/').pop().replace(/:free$/i, '').split(/[-_\s]+/).filter(Boolean)
    .map(w => UP[w.toLowerCase()] || (/^\d+(\.\d+)?[bkm]$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ')
}
const priceOf = m => [m.pricing?.prompt, m.pricing?.completion, m.price, m.input_price, m.output_price].filter(v => v != null && v !== '').map(Number)
const isPaid = m => priceOf(m).some(v => v > 0) || m.is_free === false || m.free === false || m.is_paid === true
const isFree = m => /:free$/i.test(m.id) || m.is_free === true || m.free === true || (priceOf(m).length > 0 && priceOf(m).every(v => v === 0))

// GET /v1/models -> only FREE models, shown by name (never by id)
export function mapModels(res) {
  const findArr = (o, d = 0) => {
    if (Array.isArray(o)) return o
    if (!o || typeof o !== 'object' || d > 4) return null
    for (const key of ['data', 'models', 'items', 'list']) { const r = findArr(o[key], d + 1); if (r) return r }
    for (const v of Object.values(o)) { const r = findArr(v, d + 1); if (r) return r }
    return null
  }
  const all = (findArr(res) || []).map((m) => (typeof m === 'string' ? { id: m } : m)).map((m) => {
    const slug = [m.model_id, m.model, m.slug, m.openrouter_id].find((v) => typeof v === 'string' && v) || (typeof m.id === 'string' && isNaN(m.id) ? m.id : null) || (typeof m.name === 'string' && m.name.includes('/') ? m.name : null)
    const id = String(slug || m.id)
    const name = (m.display_name || (m.name && !String(m.name).includes('/') ? String(m.name).replace(/\s*\(free\)\s*$/i, '').replace(/^([^:]{1,30}):\s*/, '$1 ') : '') || prettyModel(id)).trim()
    return { ...m, id, name, provider: id.includes('/') ? prettyModel(id.split('/')[0]) : '' }
  }).filter((m) => m.id && m.id !== 'undefined')
  // Free = ":free" id, is_free flag, or 0 price. If the server gives no price info at all, it is already a free list.
  const known = all.some(m => isFree(m) || isPaid(m))
  const seen = new Set()
  return all.filter(m => (known ? isFree(m) && !isPaid(m) : true))
    .filter(m => !seen.has(m.id) && seen.add(m.id))
    .map(({ id, name, provider }) => ({ id, name, provider }))
}

// ids the server gave the saved messages (so they can be edited / deleted later)
export function messageIds(res) {
  const d = res?.data ?? res ?? {}
  // edit API: data.messages = [ {role:'user',…}, {role:'assistant',…} ]
  const list = Array.isArray(d.messages) ? d.messages : []
  const u = d.user_message || d.userMessage || d.question || [...list].reverse().find(m => isUserMsg(m)) || null
  const a = d.assistant_message || d.assistantMessage || d.ai_message || d.reply_message || (typeof d.reply === 'object' ? d.reply : null) || [...list].reverse().find(m => !isUserMsg(m)) || null
  return { user: u?.id != null ? String(u.id) : null, assistant: a?.id != null ? String(a.id) : null }
}
