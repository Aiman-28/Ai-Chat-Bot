// =====================================================================================
//  API layer – MOCK VERSION (no Laravel backend, no fetch).
//  Every function keeps the same name, arguments and answer shape as the real API, so the
//  stores and pages did not change. The fake server + data live in ./mockServer.js.
//
//  Demo login:  demo@nyx.app  /  Demo@1234      (locked chat passcode: 1234)
// =====================================================================================
import {
  db, persist, nextId, latency, wait, fail, invalid, MockError, MODELS,
  issueToken, userFromToken, publicUser, dropTokens, mockReply, fileToDataUrl, dataUrlToBlob
} from './mockServer'

// file links: in mock mode everything is a data: URL (or already a full link) -> returned as is
export function fileUrl(u) { return u }

const TOKEN_KEY = 'access_token'
const REMEMBER_KEY = 'remember_token'
export const getToken = () => { try { const v = localStorage.getItem(TOKEN_KEY); return v && v !== 'null' && v !== 'undefined' ? v : null } catch { return null } }
export const hasSession = () => !!(getToken() || getRememberToken())
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch {} }
export const getRememberToken = () => { try { return localStorage.getItem(REMEMBER_KEY) } catch { return null } }
export const setRememberToken = (t) => { try { t ? localStorage.setItem(REMEMBER_KEY, t) : localStorage.removeItem(REMEMBER_KEY) } catch {} }

export class ApiError extends Error {
  constructor(message, status, errors) { super(message); this.status = status; this.errors = errors || {} }
}

function handleExpired() {
  setToken(null); setRememberToken(null)
  try { localStorage.removeItem('nyx_user') } catch {}
  if (!/^\/(login|register|forgot-password|reset-password)/.test(window.location.pathname)) window.location.replace('/login?expired=1')
}

// runs one fake endpoint: waits a bit, checks the login when needed, turns errors into ApiError
async function run(label, fn, { auth = true } = {}) {
  await latency()
  try {
    const me = auth ? userFromToken(getToken(), getRememberToken()) : null
    const out = await fn(me)
    console.info(`[MOCK API] ${label} -> 200`, out)
    return out
  } catch (e) {
    if (!(e instanceof MockError)) throw e
    console.info(`[MOCK API] ${label} -> ${e.status}`, e.message)
    if (e.status === 401 && auth) { handleExpired(); throw new ApiError('Session expired. Please log in again.', 401) }
    throw new ApiError(e.message, e.status, e.errors)
  }
}
const ok = (message, data) => ({ status: true, message, ...(data !== undefined ? { data } : {}) })
const paginate = (rows, page = 1, per = 15) => {
  page = Math.max(1, Number(page) || 1); per = Math.max(1, Number(per) || 15)
  const last = Math.max(1, Math.ceil(rows.length / per))
  return { status: true, data: { data: rows.slice((page - 1) * per, page * per), current_page: page, per_page: per, total: rows.length, last_page: last } }
}
const touch = (x) => { x.updated_at = new Date().toISOString(); return x }

// ---- ownership helpers ----
const myChat = (me, id) => db().chats.find(c => c.id === Number(id) && c.user_id === me.id) || fail(404, 'No query results for model [App\\Models\\Chat] ' + id)
const myProject = (me, id) => db().projects.find(p => p.id === Number(id) && p.user_id === me.id) || fail(404, 'Project not found.')
const myLib = (me, id) => db().library.find(l => l.id === Number(id) && l.user_id === me.id) || fail(404, 'Library item not found.')
const chatOut = (c) => ({ ...c, locked: c.is_locked, archived: c.is_archived })
const msgOut = (m) => ({ ...m })

// ===================================================================== auth ===
export const registerUser = ({ name, email, password, password_confirmation }) => run('POST /v1/auth/register', () => {
  email = String(email || '').trim().toLowerCase()
  if (!name?.trim()) invalid('name', 'The name field is required.')
  if (db().users.some(u => u.email === email)) invalid('email', 'The email has already been taken.')
  if (!password || password.length < 8) invalid('password', 'The password field must be at least 8 characters.')
  if (password !== password_confirmation) invalid('password', 'The password field confirmation does not match.')
  const u = { id: nextId('user'), name: name.trim(), email, password, passcode: null, avatar: null, settings: { default_model: MODELS[0].id }, email_verified_at: new Date().toISOString(), created_at: new Date().toISOString() }
  db().users.push(u); persist()
  return ok('Registration successful. You can log in now.', { user: publicUser(u) })
}, { auth: false })

export const loginUser = ({ email, password, is_remember }) => run('POST /v1/auth/login', () => {
  const u = db().users.find(u => u.email === String(email || '').trim().toLowerCase())
  if (!u || u.password !== password) invalid('email', 'These credentials do not match our records.')
  const t = issueToken(u, is_remember)
  return ok('Login successful.', { user: publicUser(u), ...t, token_type: 'Bearer' })
}, { auth: false })

export const logoutUser = () => run('POST /v1/auth/logout', () => {
  const d = db(); delete d.tokens[getToken()]; delete d.tokens[getRememberToken()]; persist()
  return ok('Logged out successfully.')
})

// ============================================================ user / settings ===
export const getUser = () => run('GET /v1/user', (me) => ok('User', { user: publicUser(me), settings: { ...me.settings } }))

export const updateUserProfile = (payload) => run('PUT /v1/user/profile', (me) => {
  const email = String(payload.email ?? me.email).trim().toLowerCase()
  if (db().users.some(u => u.email === email && u.id !== me.id)) invalid('email', 'The email has already been taken.')
  if (payload.password) {
    if (payload.current_password !== me.password) invalid('current_password', 'The current password is incorrect.')
    if (payload.password.length < 8) invalid('password', 'The password field must be at least 8 characters.')
    if (payload.password !== payload.password_confirmation) invalid('password', 'The password field confirmation does not match.')
    me.password = payload.password
  }
  if (payload.name) me.name = payload.name
  me.email = email; persist()
  return ok('Profile updated successfully.', { user: publicUser(me) })
})

export const saveUserSettings = (payload) => run('PUT /v1/user/settings', (me) => {
  if (payload.default_model && !MODELS.some(m => m.id === payload.default_model)) invalid('default_model', 'The selected default model is invalid.')
  me.settings = { ...me.settings, ...payload }; persist()
  return ok('Settings saved.', { settings: me.settings })
})

export const saveChatPasscode = (payload) => run('PUT /v1/settings/passcode', (me) => {
  const p = String(payload.passcode ?? '')
  if (!/^\d{4,6}$/.test(p)) invalid('passcode', 'The passcode must be 4 to 6 digits.')
  if (p !== String(payload.passcode_confirmation ?? '')) invalid('passcode', 'The passcode confirmation does not match.')
  me.passcode = p; persist()
  return ok('Chat passcode saved.')
})

export const deleteApiKeyRequest = () => run('DELETE /v1/settings/api-key', () => ok('API key removed.'))
export const getModels = () => run('GET /v1/models', () => ok('Models', MODELS.map(m => ({ ...m }))))

// ================================================================= projects ===
export const listProjects = () => run('GET /v1/projects', (me) =>
  ok('Projects', db().projects.filter(p => p.user_id === me.id).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(p => ({ ...p }))))

export const createProject = (body) => run('POST /v1/projects', (me) => {
  if (!body?.name?.trim()) invalid('name', 'The name field is required.')
  const t = new Date().toISOString(), p = { id: nextId('project'), user_id: me.id, name: body.name.trim(), description: body.description || '', created_at: t, updated_at: t }
  db().projects.push(p); persist()
  return ok('Project created.', { ...p })
})

export const updateProjectApi = (id, body) => run(`PATCH /v1/projects/${id}`, (me) => {
  const p = myProject(me, id)
  if ('name' in body) { if (!String(body.name).trim()) invalid('name', 'The name field is required.'); p.name = String(body.name).trim() }
  if ('description' in body) p.description = body.description || ''
  touch(p); persist(); return ok('Project updated.', { ...p })
})

export const deleteProjectApi = (id) => run(`DELETE /v1/projects/${id}`, (me) => {
  const p = myProject(me, id), d = db()
  d.projects = d.projects.filter(x => x !== p)
  d.chats.forEach(c => { if (c.project_id === p.id) c.project_id = null })
  persist(); return ok('Project deleted.')
})

// ==================================================================== chats ===
export const createChatApi = (body) => run('POST /v1/chats', (me) => {
  if (body.project_id != null) myProject(me, body.project_id)
  const t = new Date().toISOString()
  const c = { id: nextId('chat'), user_id: me.id, title: body.title || 'New chat', model: body.model || me.settings.default_model, project_id: body.project_id != null ? Number(body.project_id) : null, is_locked: false, is_archived: false, created_at: t, updated_at: t }
  db().chats.push(c); persist()
  return ok('Chat created.', chatOut(c))
})

export const listChats = (params = {}) => run('GET /v1/chats', (me) => {
  const q = String(params.q || '').toLowerCase(), archived = String(params.archived ?? '0') === '1'
  const rows = db().chats.filter(c => c.user_id === me.id && c.is_archived === archived && (!q || c.title.toLowerCase().includes(q)))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(chatOut)
  return paginate(rows, params.page, params.per_page)
})

export const getChat = (id) => run(`GET /v1/chats/${id}`, (me) => ok('Chat', chatOut(myChat(me, id))))

export const updateChatApi = (id, body) => run(`PATCH /v1/chats/${id}`, (me) => {
  const c = myChat(me, id)
  if ('title' in body) c.title = String(body.title || 'New chat').slice(0, 255)
  if ('model' in body) { if (!MODELS.some(m => m.id === body.model)) invalid('model', 'The selected model is invalid.'); c.model = body.model }
  if ('project_id' in body) { if (body.project_id != null) myProject(me, body.project_id); c.project_id = body.project_id != null ? Number(body.project_id) : null }
  if ('is_archived' in body || 'archived' in body) c.is_archived = !!(body.is_archived ?? body.archived)
  touch(c); persist(); return ok('Chat updated.', chatOut(c))
})

export const duplicateChatApi = (id) => run(`POST /v1/chats/${id}/duplicate`, (me) => {
  const src = myChat(me, id), d = db(), t = new Date().toISOString()
  const c = { ...src, id: nextId('chat'), title: src.title + ' (copy)', is_locked: false, created_at: t, updated_at: t }
  d.chats.push(c)
  d.messages.filter(m => m.chat_id === src.id).forEach(m => d.messages.push({ ...m, id: nextId('message'), chat_id: c.id }))
  persist(); return ok('Chat duplicated.', chatOut(c))
})

export const lockChatApi = (id) => run(`POST /v1/chats/${id}/lock`, (me) => {
  if (!me.passcode) fail(422, 'Set a chat passcode in Settings → Security first.')
  const c = myChat(me, id); c.is_locked = true; persist(); return ok('Chat locked.', chatOut(c))
})

export const unlockChatApi = (id, code) => run(`POST /v1/chats/${id}/unlock`, (me) => {
  const c = myChat(me, id)
  if (!me.passcode || String(code) !== String(me.passcode)) invalid('code', 'The passcode is incorrect.')
  c.is_locked = false; persist(); return ok('Chat unlocked.', chatOut(c))
})

export const deleteChatApi = (id) => run(`DELETE /v1/chats/${id}`, (me) => {
  const c = myChat(me, id), d = db()
  d.chats = d.chats.filter(x => x !== c); d.messages = d.messages.filter(m => m.chat_id !== c.id)
  persist(); return ok('Chat deleted.')
})

export const deleteAllChatsApi = () => run('DELETE /v1/chats', (me) => {
  const d = db(), ids = new Set(d.chats.filter(c => c.user_id === me.id).map(c => c.id))
  d.chats = d.chats.filter(c => !ids.has(c.id)); d.messages = d.messages.filter(m => !ids.has(m.chat_id))
  persist(); return ok(`${ids.size} chats deleted.`)
})

// ================================================================= messages ===
function reply(me, c, text, model) {
  const t = new Date().toISOString()
  const u = { id: nextId('message'), chat_id: c.id, role: 'user', content: String(text), model: null, created_at: t }
  const a = { id: nextId('message'), chat_id: c.id, role: 'assistant', content: mockReply(text, model || c.model), model: model || c.model, created_at: t }
  db().messages.push(u, a); touch(c); persist()
  return { u, a }
}
const assertMessage = (body) => {
  if (!String(body?.message || '').trim()) invalid('message', 'The message field is required.')
  if (String(body.message).length > 4000) invalid('message', 'The message field must not be greater than 4000 characters.')
  if (body.model && !MODELS.some(m => m.id === body.model)) invalid('model', 'The selected model is invalid.')
}

export const sendMessageApi = async (id, body) => {
  await wait(500 + Math.random() * 700)   // "AI is thinking"
  return run(`POST /v1/chat/${id}/message`, (me) => {
    const c = myChat(me, id); if (c.is_locked) fail(423, 'This chat is locked.')
    assertMessage(body)
    const { u, a } = reply(me, c, body.message, body.model)
    return ok('Message sent.', { user_message: msgOut(u), assistant_message: msgOut(a) })
  })
}

export const listMessagesApi = (id) => run(`GET /v1/chat/${id}/message`, (me) => {
  const c = myChat(me, id); if (c.is_locked) fail(423, 'This chat is locked.')
  return ok('Messages', db().messages.filter(m => m.chat_id === c.id).sort((a, b) => a.id - b.id).map(msgOut))
})

// PATCH: new text for one of your messages -> later messages go, a new AI reply comes back
export const editMessageApi = async (chatId, msgId, body) => {
  await wait(500 + Math.random() * 600)
  return run(`PATCH /v1/chat/${chatId}/message/${msgId}`, (me) => {
    const c = myChat(me, chatId), d = db()
    assertMessage(body)
    const m = d.messages.find(x => x.id === Number(msgId) && x.chat_id === c.id) || fail(404, 'Message not found.')
    if (m.role !== 'user') fail(422, 'Only your own messages can be edited.')
    d.messages = d.messages.filter(x => !(x.chat_id === c.id && x.id > m.id))
    m.content = String(body.message)
    const a = { id: nextId('message'), chat_id: c.id, role: 'assistant', content: mockReply(body.message, body.model || c.model), model: body.model || c.model, created_at: new Date().toISOString() }
    d.messages.push(a); touch(c); persist()
    return ok('Message updated.', { messages: [msgOut(m), msgOut(a)], conversation: chatOut(c) })
  })
}

export const deleteMessageApi = (chatId, msgId) => run(`DELETE /v1/chat/${chatId}/message/${msgId}`, (me) => {
  const c = myChat(me, chatId), d = db()
  const m = d.messages.find(x => x.id === Number(msgId) && x.chat_id === c.id) || fail(404, 'Message not found.')
  d.messages = d.messages.filter(x => x !== m); persist()
  return ok('Message deleted.')
})

// ======================================================== password / account ===
export const forgotPasswordApi = (email) => run('POST /v1/forgetpassword', () => {
  email = String(email || '').trim().toLowerCase()
  const u = db().users.find(u => u.email === email) || invalid('email', "We can't find a user with that email address.")
  const token = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10)
  db().resets[token] = { userId: u.id, at: Date.now() }; persist()
  // mock: no email is sent, so the token comes back here and the page goes straight to "new password"
  return ok('Password reset link sent (mock: no email, continue below).', { token })
}, { auth: false })

export const resetPasswordApi = (token, body) => run('POST /v1/forgetpassword/{token}', () => {
  const r = db().resets[token]; if (!r || Date.now() - r.at > 3600e3) invalid('token', 'This password reset token is invalid or expired.')
  if (!body.password || body.password.length < 8) invalid('password', 'The password field must be at least 8 characters.')
  if (body.password !== body.password_confirmation) invalid('password', 'The password field confirmation does not match.')
  const u = db().users.find(u => u.id === r.userId); u.password = body.password
  delete db().resets[token]; dropTokens(u.id); persist()
  return ok('Your password has been reset.')
}, { auth: false })

export const deleteAccountApi = (password) => run('DELETE /v1/user', (me) => {
  if (password !== me.password) invalid('password', 'The password is incorrect.')
  const d = db(), chatIds = new Set(d.chats.filter(c => c.user_id === me.id).map(c => c.id))
  d.users = d.users.filter(u => u !== me); d.projects = d.projects.filter(p => p.user_id !== me.id)
  d.chats = d.chats.filter(c => !chatIds.has(c.id)); d.messages = d.messages.filter(m => !chatIds.has(m.chat_id))
  d.library = d.library.filter(l => l.user_id !== me.id); dropTokens(me.id); persist()
  return { status: true, message: 'Account deleted successfully.' }
})

// is this the user's current password? (used so reset cannot set the old one again)
export async function isCurrentPassword(email, password) {
  await latency()
  const u = db().users.find(u => u.email === String(email || '').trim().toLowerCase())
  return !!u && u.password === password
}

// ======================================================= avatar / verification ===
export const uploadAvatarApi = (file) => run('POST /v1/users/avatar', async (me) => {
  if (!/^image\/(jpe?g|png|webp)$/.test(file?.type || '')) invalid('avatar', 'The avatar must be a file of type: jpg, jpeg, png, webp.')
  if (file.size > 2 * 1024 * 1024) invalid('avatar', 'The avatar must not be greater than 2048 kilobytes.')
  const url = await fileToDataUrl(file, 400000) || fail(422, 'Could not read this image.')
  me.avatar = url; persist()
  return ok('Profile image updated successfully.', { avatar_path: 'avatars/' + me.id + '.jpg', avatar_url: url })
})

export async function getAvatarApi() {
  return run('GET /v1/users/avatar', (me) => me.avatar ? dataUrlToBlob(me.avatar) : null)
}

export const resendVerificationApi = () => run('POST /v1/email/resend', () => ok('Verification email sent (mock).'), { auth: false })
export const verifyEmailApi = () => run('GET /v1/email/verify', () => ok('Your email is verified.'), { auth: false })
export const verifyEmailTokenApi = () => run('GET /v1/verify-email', () => ok('Your email is verified.'), { auth: false })

// ================================================================== library ===
const libOut = (l) => ({ ...l })
export const listLibraryApi = (type, page = 1) => run('GET /v1/library', (me) => {
  const rows = db().library.filter(l => l.user_id === me.id && (!type || l.type === type)).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(libOut)
  return paginate(rows, page, 50)
})

// body: { title, content, attachment (File), notes, type }
export const saveLibraryApi = ({ title, content, attachment, notes, type }) => run('POST /v1/library', async (me) => {
  let att = null
  if (attachment) att = await fileToDataUrl(attachment)
  const isImg = attachment?.type?.startsWith('image/') || /^data:image\//.test(content || '')
  const t = new Date().toISOString()
  const row = { id: nextId('library'), user_id: me.id, title: title || attachment?.name || 'Untitled', type: type || (isImg ? 'image' : 'text'), content: String(content || '').slice(0, 20000), notes: notes || '', attachment_url: att, attachment_size: attachment?.size || 0, created_at: t, updated_at: t }
  db().library.push(row); persist()
  return ok('Saved to library.', libOut(row))
})

export const updateLibraryApi = (id, { title, content }) => run(`PATCH /v1/library/${id}`, (me) => {
  const l = myLib(me, id)
  if (title !== undefined) l.title = title || 'Untitled'
  if (content !== undefined) l.content = String(content).slice(0, 20000)
  touch(l); persist(); return ok('Library item updated.', libOut(l))
})

export const deleteLibraryApi = (id) => run(`DELETE /v1/library/${id}`, (me) => {
  const l = myLib(me, id); db().library = db().library.filter(x => x !== l); persist()
  return ok('Library item deleted.')
})
