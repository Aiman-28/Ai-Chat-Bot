import { defineStore } from 'pinia'
import {
  getModels, saveUserSettings, listProjects, createProject, updateProjectApi, deleteProjectApi,
  createChatApi, listChats, updateChatApi, duplicateChatApi, lockChatApi, unlockChatApi, deleteChatApi, deleteAllChatsApi,
  sendMessageApi, listMessagesApi
  , editMessageApi, deleteMessageApi, getChat
} from '../lib/api'
import { toList, toItem, isUserMsg, replyText, mapModels, lastPage, hasMore, messageIds } from '../lib/parse'
import { useUi } from './ui'
import { useLibrary } from './library'
import { fileText, fitMessage, languageRule, prepareMessage, stripContext, imageUrl, loadImage } from '../lib/tools'

// ---- local cache (per user) so a refresh never shows an empty sidebar ----
const cacheKey = () => { try { const u = JSON.parse(localStorage.getItem('nyx_user')); return 'nyx_cache_' + (u?.id ?? u?.email ?? 'x') } catch { return 'nyx_cache_x' } }
const readCache = () => { try { return JSON.parse(localStorage.getItem(cacheKey())) || {} } catch { return {} } }
// which chat belongs to which project (chatId -> projectId), remembered per user.
// Needed when the server does not save project_id, or leaves project chats out of GET /v1/chats.
// chat -> project, remembered in this browser in case the server answers project_id: null.
// v2 stores WHEN the chat was made too: a saved entry is used only for that same chat
// (if the server re-uses an id after chats were deleted, the new chat does not land in the old project).
const projKey = () => cacheKey().replace('nyx_cache_', 'nyx_projchats2_')
const readProj = () => { try { return JSON.parse(localStorage.getItem(projKey())) || {} } catch { return {} } }
const writeProj = (m) => { try { localStorage.setItem(projKey(), JSON.stringify(m)) } catch {} }
const pmGet = (pm, c) => { const e = pm[c.id]; if (!e) return null; return Math.abs((c.created || 0) - (e.at || 0)) < 10 * 60 * 1000 ? e.p : null }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const COLORS = ['#8b5cf6', '#ec4899', '#06b6d4', '#22c55e', '#f59e0b', '#ef4444']
const OPEN_CTX = '\n\n[nyx-context]\n', CLOSE_CTX = '\n[/nyx-context]'
const sleep = ms => new Promise(r => setTimeout(r, ms))

const mapMsg = (m) => ({ id: String(m.id ?? uid()), sid: m.id != null ? String(m.id) : null, role: isUserMsg(m) ? 'user' : 'assistant', content: stripContext(m.content || m.message || m.response || m.reply || m.text || ''), model: m.model || '', time: Date.parse(m.created_at) || Date.now() })
// model you picked: remembered in this browser (per chat + last pick), so refresh / reopening keeps it
const pickKey = () => 'nyx_models_' + cacheKey()
export const readPicks = () => { try { return JSON.parse(localStorage.getItem(pickKey())) || {} } catch { return {} } }
export const savePick = (chatId, model) => { const m = readPicks(); if (chatId) m[chatId] = model; m.last = model; try { localStorage.setItem(pickKey(), JSON.stringify(m)) } catch {} }
// Attachments: the message API keeps only text, so the files you sent with a message are
// remembered in this browser (name/type/size + the Library item that holds the file) and put back after refresh.
const attKey = () => 'nyx_att_' + cacheKey()
const readAtt = () => { try { return JSON.parse(localStorage.getItem(attKey())) || {} } catch { return {} } }
function rememberFiles(chatId, msg, files) {
  const all = readAtt(), list = all[chatId] || (all[chatId] = [])
  list.push({ sid: msg.sid || null, text: (msg.content || '').slice(0, 200), time: msg.time, files: files.map(f => ({ name: f.name, type: f.type, size: f.size, libId: f.libId || null, text: f.text ? f.text.slice(0, 20000) : undefined })) })
  all[chatId] = list.slice(-200); try { localStorage.setItem(attKey(), JSON.stringify(all)) } catch {}
}
// put saved attachments back on the user messages of a chat (match by server id, then by text)
export async function restoreFiles(chatId, messages) {
  const list = readAtt()[chatId]; if (!list?.length || !messages?.length) return
  const lib = useLibrary(); if (!lib.loaded) lib.load(false)
  const used = new Set()
  for (const a of list) {
    const m = messages.find(x => x.role === 'user' && !used.has(x) && !x.files?.length && ((a.sid && String(x.sid) === String(a.sid)) || (x.content || '').slice(0, 200) === a.text))
    if (!m) continue; used.add(m)
    m.files = await Promise.all(a.files.map(async f => {
      const it = f.libId && lib.items.find(i => i.id === f.libId)
      return { ...f, url: it && f.type?.startsWith('image') ? await lib.blobFor(it) : null, restored: true }
    }))
  }
}
const mapChat = (c, old) => ({
  id: String(c.id), title: c.title || 'New chat', model: readPicks()[String(c.id)] || c.model || old?.model || null,
  projectId: c.project_id != null ? String(c.project_id) : null,
  locked: !!(c.locked ?? c.is_locked), archived: !!(c.archived ?? c.is_archived),
  updated: Date.parse(c.updated_at || c.created_at) || Date.now(), created: Date.parse(c.created_at) || old?.created || Date.now(),
  messages: old?.messages || [], loaded: old?.loaded || false
})

export const useChat = defineStore('chat', {
  state: () => ({
    conversations: [], projects: [], models: [],
    library: [], libraryLoading: false, files: [],          // built from GET /v1/chats/{id}/message (no separate library API)
    activeId: null, pendingProject: null, pendingAt: 0,
    settings: { defaultModel: '' },             // from GET /v1/user (settings.default_model)
    typing: false, status: '', busy: false, stopNow: false, ready: false, loadingMsgs: false, unlocked: {}, badModels: [], _mp: null, _pp: null, _cp: null, pins: [], projPins: (() => { try { return JSON.parse(localStorage.getItem('nyx_projpins')) || [] } catch { return [] } })()
  }),
  getters: {
    active: s => s.conversations.find(c => c.id === s.activeId),
    sorted: s => [...s.conversations].filter(c => !c.archived).sort((a, b) => b.updated - a.updated),
    // what the sidebar / History show: real conversations only (no empty "New chat" placeholders)
    listed() { return this.sorted.filter(c => !(c.title === 'New chat' && !c.messages.some(m => m.role === 'user') && c.id !== this.activeId)) }
  },
  actions: {
    // only free models from GET /v1/models can be used
    // a model that is really in the free list (the server answers 422 for anything else)
    freeModel(id) {
      if (!this.models.length) return id || readPicks().last || this.settings.defaultModel || ''   // list not loaded yet: keep the choice
      const ok = (x) => x && this.models.some(m => m.id === x)
      return [id, readPicks().last, this.settings.defaultModel].find(ok) || this.models[0].id
    },
    err(e, title) { useUi().toast((title ? title + ': ' : '') + (e?.message || e), 'error') },

    // Load everything after login
    async init() {
      // 1) show what we had before the refresh straight away
      const c = readCache()
      if (c.conversations?.length && !this.conversations.length) this.conversations = c.conversations.map(x => ({ ...x, loaded: !!x.messages?.length }))
      if (c.projects?.length && !this.projects.length) this.projects = c.projects
      if (c.files) this.files = c.files
      if (c.models?.length && !this.models.length) this.models = c.models
      this.ready = true
      this.pins = this.pinned()
      // 2) GET /v1/chats only on pages that show chats (or when there is no saved copy yet)
      if (!Array.isArray(c.conversations) || /^\/(chat|history|projects)/.test(location.pathname)) await this.ensureChats()   // no saved list at all (first login) -> load once
    },
    // GET /v1/chats once per page load
    ensureChats() { if (!this._cp) this._cp = this.loadChats().then(() => this.saveCache()).catch(() => { this._cp = null }); return this._cp },
    // GET /v1/models once per session, only when needed (model menu, sending, Settings → Models)
    ensureModels() { if (!this._mp) this._mp = this.fetchModels().then(() => this.saveCache()); return this._mp },
    // GET /v1/projects once per session, only when needed (Projects page / menus)
    ensureProjects() { if (!this._pp) this._pp = this.loadProjects().then(() => this.saveCache()); return this._pp },
    saveCache() {
      try {
        localStorage.setItem(cacheKey(), JSON.stringify({
          conversations: this.conversations.map(c => ({ ...c, loaded: false, messages: (c.messages || []).filter(m => !m.error).slice(-60).map(({ files, ...m }) => m) })),
          projects: this.projects, models: this.models, files: this.files.slice(0, 100)
        }))
      } catch {}
    },
    reset() { this.conversations = []; this.projects = []; this.library = []; this.models = []; this.settings.defaultModel = ''; this.activeId = null; this.ready = false; this.unlocked = {}; this._mp = null; this._pp = null; this._cp = null },

    // 6. GET /v1/models
    async fetchModels() {
      try {
        this.models = mapModels(await getModels())
        const ids = this.models.map(m => m.id)
        if (!ids.includes(this.settings.defaultModel)) this.settings.defaultModel = this.models[0]?.id || ''
      } catch (e) { if (e.status !== 401) this.err(e, 'Models') }
    },
    // 3. PUT /v1/user/settings { default_model }
    async saveDefaultModel(id) {
      await saveUserSettings({ default_model: id })
      this.settings.defaultModel = id
    },

    // 8. GET /v1/projects
    async loadProjects() {
      try {
        const list = toList(await listProjects()).map((p, i) => this.mapProject(p, i))
        // keep the cached list if the server answer could not be read (empty) but we had projects before
        if (list.length || !this.projects.length) this.projects = list
        else console.warn('[Nyx] GET /v1/projects returned no readable list – keeping cached projects')
      } catch (e) { if (e.status !== 401) this.err(e, 'Projects') }
    },
    // colour is not stored anywhere: it is picked from the project id so it stays the same
    mapProject(p) { const id = String(p.id); return { id, name: p.name, description: p.description || '', color: p.color || COLORS[(Number(id) || id.length) % COLORS.length], created: Date.parse(p.created_at) || Date.now() } },
    // 7. POST /v1/projects
    async createProject(name, description = '') {
      const p = toItem(await createProject({ name, description }))
      if (!p?.id) throw new Error('The server did not return the new project.')
      const mp = this.mapProject(p); this.projects.unshift(mp); this.saveCache(); return mp
    },
    // 9. PATCH /v1/projects/{id}?action=edit
    async updateProject(id, body) {
      await updateProjectApi(id, body)
      const p = this.projects.find(p => p.id === id); if (p) Object.assign(p, body)
    },
    // 10. DELETE /v1/projects/{id}?action=delete
    async deleteProject(id) {
      await deleteProjectApi(id)
      this.projects = this.projects.filter(p => p.id !== id)
      this.conversations.forEach(c => { if (c.projectId === id) c.projectId = null })
      const pm = readProj(); for (const k of Object.keys(pm)) if (pm[k]?.p === id) delete pm[k]; writeProj(pm)
      this.saveCache()
    },

    // 12. GET /v1/chats?archived=&page=&per_page=
    async loadChats() {
      const all = []; let okCalls = 0, firstErr = null
      // each request on its own: if "archived=1" fails, the normal chats still load
      // only active chats: archived chats are not shown anywhere in Nyx, so no extra "archived=1" call
      for (const archived of [0]) {
        for (let page = 1; page <= 20; page++) {
          try {
            const res = await listChats({ archived, page, per_page: 100 })
            const items = toList(res); okCalls++
            const fresh = items.filter(c => !all.some(a => String(a.id) === String(c.id)))
            all.push(...fresh)
            // server tells us about pages -> follow it; it says nothing -> ask for the next page until it comes back empty
            const told = res && (JSON.stringify(res).includes('last_page') || JSON.stringify(res).includes('next_page_url'))
            if (told ? !hasMore(res, page) : (!fresh.length || items.length < 10)) break
          } catch (e) { if (e.status === 401) return; firstErr ??= e; break }
        }
      }
      if (!okCalls) { if (firstErr) this.err(firstErr, 'Chats'); return }   // keep cached chats
      const seen = new Set()
      const list = all.filter(c => c?.id != null && !seen.has(String(c.id)) && seen.add(String(c.id)))
        .map(c => mapChat(c, this.conversations.find(o => o.id === String(c.id))))
      // project chats: keep them in their project even if the server answers project_id: null,
      // and fetch the ones GET /v1/chats did not return (GET /v1/chats/{id}, only for those)
      const pm = readProj()
      for (const c of list) { const saved = pmGet(pm, c); if (!c.projectId && saved) c.projectId = saved; else if (c.projectId) pm[c.id] = { p: c.projectId, at: c.created } }
      writeProj(pm)
      // chats are NEVER dropped just because this list did not include them (the server may leave out project chats,
      // new chats, or other pages). A chat only goes when you delete it, or when the server answers 404 for it
      // (opening it or deleting it).
      const have = new Set(list.map(c => c.id))
      for (const o of this.conversations) if (!have.has(o.id) && !String(o.id).startsWith('tmp')) { const pid = o.projectId || pmGet(pm, o); if (pid) o.projectId = pid; list.push(o) }
      if (list.length || !this.conversations.length) this.conversations = list
      else console.warn('[Nyx] GET /v1/chats returned no readable list – keeping cached chats')
    },
    // 21. GET /v1/chats/{id}/message
    async openChat(id) {
      this.activeId = id
      const c = this.active
      if (!c || (c.locked && !this.unlocked[id])) return
      if (c.loaded) return restoreFiles(c.id, c.messages)   // cached messages: put attachments back
      this.loadingMsgs = true
      try { const res = await listMessagesApi(id); const list = toList(res); if (list.length || !c.messages.length) c.messages = list.map(mapMsg); await restoreFiles(c.id, c.messages); c.loaded = true; this.saveCache() }
      catch (e) { if (e.status === 404) { this.conversations = this.conversations.filter(x => x.id !== id); this.activeId = null; this.saveCache() } else this.err(e, 'Messages') }
      finally { this.loadingMsgs = false }
    },
    // 11. POST /v1/chats { title, model, project_id }
    async createChat({ title = 'New chat', model, projectId } = {}) {
      projectId = projectId ?? this.pendingProject
      await this.ensureModels()
      const body = { title, model: this.freeModel(model), ...(projectId ? { project_id: Number(projectId) } : {}) }
      const sv = toItem(await createChatApi(body))
      if (!sv?.id) throw new Error('The server did not return the new chat.')
      // some servers ignore project_id on create (answer has "project_id": null) -> set it with PATCH so the chat stays in the project
      if (body.project_id && sv.project_id == null) { try { await updateChatApi(sv.id, { project_id: body.project_id }) } catch {} }
      const c = mapChat({ ...body, ...sv, project_id: sv.project_id ?? body.project_id })
      c.model = body.model; savePick(c.id, body.model); c.loaded = true
      { const pm = readProj(); if (projectId) { c.projectId = String(projectId); pm[c.id] = { p: c.projectId, at: c.created } } else { c.projectId = null; delete pm[c.id] } writeProj(pm) }   // a new normal chat never takes an old note
      this.conversations.unshift(c); this.activeId = c.id; this.pendingProject = null
      this.saveCache()
      return this.conversations[0]   // the reactive copy – so messages pushed into it show on screen
    },
    // 14. PATCH /v1/chats/{id}?action=edit
    async updateChat(id, body) {
      await updateChatApi(id, body)
      const c = this.conversations.find(c => c.id === id)
      if (c) { if ('title' in body) c.title = body.title; if ('project_id' in body) c.projectId = body.project_id != null ? String(body.project_id) : null; if ('model' in body) c.model = body.model }
      if ('project_id' in body) { const pm = readProj(); if (body.project_id != null) pm[id] = { p: String(body.project_id), at: c?.created || Date.now() }; else delete pm[id]; writeProj(pm) }
      this.saveCache()
    },
    // Pin (kept in this browser, like ChatGPT's Pinned list)
    pinned() { try { return JSON.parse(localStorage.getItem('nyx_pins_' + cacheKey())) || [] } catch { return [] } },
    togglePin(id) {
      const s = new Set(this.pins.length ? this.pins : this.pinned()); s.has(id) ? s.delete(id) : s.add(id)
      this.pins = [...s]; try { localStorage.setItem('nyx_pins_' + cacheKey(), JSON.stringify(this.pins)) } catch {}
      return s.has(id)
    },
    // pinned projects come first (kept in this browser) – shared by the sidebar and the Projects pages
    togglePinProject(id) {
      const s = new Set(this.projPins); s.has(id) ? s.delete(id) : s.add(id); this.projPins = [...s]
      try { localStorage.setItem('nyx_projpins', JSON.stringify(this.projPins)) } catch {}
      return s.has(id)
    },
    // ChatGPT-style project instructions + project files (kept in this browser), used in every chat of the project
    projectCtx(pid) { try { return JSON.parse(localStorage.getItem('nyx_pctx_' + pid)) || { instructions: '', files: [] } } catch { return { instructions: '', files: [] } } },
    saveProjectCtx(pid, ctx) { try { localStorage.setItem('nyx_pctx_' + pid, JSON.stringify(ctx)) } catch (e) { throw new Error('Not enough space in this browser for these files') } },
    // Archive: PATCH /v1/chats/{id} { is_archived: true } -> hidden from the sidebar
    async archiveChat(id) {
      await updateChatApi(id, { is_archived: true, archived: true })
      const c = this.conversations.find(c => c.id === id); if (c) c.archived = true
      this.saveCache()
    },
    renameChat(id, title) { return this.updateChat(id, { title }).catch(e => this.err(e, 'Rename')) },
    moveToProject(id, projectId) { return this.updateChat(id, { project_id: projectId ? Number(projectId) : null }).catch(e => this.err(e, 'Move')) },
    setChatModel(id, model) { savePick(id, model); const c = this.conversations.find(c => c.id === id); if (c) c.model = model; return updateChatApi(id, { model }).catch(() => {}) },
    // 15. POST /v1/chats/{id}/duplicate
    async duplicateChat(id) {
      const sv = toItem(await duplicateChatApi(id))
      if (!sv?.id) throw new Error('The server did not return the duplicated chat.')
      const c = mapChat(sv); this.conversations.unshift(c); this.saveCache(); return this.conversations[0]
    },
    // 16. POST /v1/chats/{id}/lock
    async lockChat(id) {
      await lockChatApi(id)
      const c = this.conversations.find(c => c.id === id); if (c) { c.locked = true; delete this.unlocked[id] }
    },
    // 17. POST /v1/chats/{id}/unlock { code }
    async unlockChat(id, code) {
      await unlockChatApi(id, code)
      const c = this.conversations.find(c => c.id === id); if (c) c.locked = false
      this.unlocked[id] = true
      // messages already here -> nothing more to load; only the unlock API is called
      if (this.activeId === id && c && !c.messages?.length) { c.loaded = false; await this.openChat(id) }
    },
    // 18. DELETE /v1/chats/{id}?action=delete
    async deleteChat(id) {
      // 404 = the server does not have this chat any more -> just remove it here too
      try { await deleteChatApi(id) } catch (e) { if (e.status !== 404) throw e }
      this.conversations = this.conversations.filter(c => c.id !== id)
      if (this.activeId === id) this.activeId = null
      const pm = readProj(); delete pm[id]; writeProj(pm)
      this.saveCache()
    },
    // 19. DELETE /v1/chats
    async deleteAllChats() { const res = await deleteAllChatsApi(); writeProj({}); this.conversations = []; this.activeId = null; this.saveCache(); return res?.message || res?.data?.message || 'All chats deleted' },

    // Library = AI answers from your saved chats on the server (GET /v1/chats/{id}/message)
    async loadLibrary() {
      this.libraryLoading = true
      const out = []
      try {
        for (const c of this.sorted.filter(c => !c.locked).slice(0, 25)) {
          if (!c.loaded) { try { c.messages = toList(await listMessagesApi(c.id)).map(mapMsg); c.loaded = true } catch { continue } }
          c.messages.filter(m => m.role === 'assistant' && m.content && !m.error)
            .forEach(m => out.push({ id: c.id + '-' + m.id, type: 'response', name: c.title, content: m.content, chatId: c.id, created: m.time }))
        }
        this.library = out.sort((a, b) => b.created - a.created)
      } finally { this.libraryLoading = false }
    },

    // 20. POST /v1/chats/{id}/message { message, model }
    // 20. POST /v1/chat/{id}/message { message, model }
    // modes = chat-bar features that were on: { web, deep, think, image }
    async send(text, files = [], chatObj, { modes = {} } = {}) {
      // always work on the reactive chat from the list, so every change is shown
      const c = (chatObj && this.conversations.find(x => x.id === chatObj.id)) || chatObj || this.active
      const used = [modes.image && 'Create image', modes.web && 'Web search', modes.deep && 'Deep research', modes.think && 'Thinking'].filter(Boolean)
      c.messages.push({ id: uid(), sid: null, role: 'user', content: text, files, modes: { ...modes }, used, time: Date.now() })
      const userMsg = c.messages[c.messages.length - 1]
      // chat made with the "New chat" button gets its real title from the first message
      if ((!c.title || c.title === 'New chat') && text) this.renameChat(c.id, text.replace(/^(\[[^\]]+\]\s*)+/, '').slice(0, 40) || 'New chat')
      // Library = files / images you attached in chats
      if (modes.image) return this.makeImage(c, userMsg)
      await this.ask(c, userMsg)
      // only after the message really went: files go to the Library and stay with the message
      const last = c.messages[c.messages.length - 1]
      if (files.length && !userMsg.failed && !last?.error) {
        const lib = useLibrary(); if (!lib.loaded) lib.load(false)
        for (const f of files) {
          if (f.fromLibrary) { f.libId = f.libId || f.fromLibrary; continue }
          if (f.url) try {
            // goes to the Library + POST /v1/library (picture -> base64, text file -> its text, other -> base64)
            const it = await lib.addDataUrl(f.url, f.name, { source: 'chat', chatId: c.id, notes: 'Saved from chat session', caption: userMsg.content || f.name }); f.libId = it?.id
          } catch {}
        }
        rememberFiles(c.id, userMsg, files)
      }
    },

    // "Create image": picture from the free Pollinations service + the AI's caption via the message API
    async makeImage(c, userMsg) {
      this.busy = true; this.typing = true; this.status = 'Creating image…'
      const prompt = userMsg.content.trim(), url = imageUrl(prompt)
      const model = this.freeModel(c.model)
      const caption = sendMessageApi(c.id, { message: prompt + OPEN_CTX + 'The user generated an image with this prompt. Reply with one short friendly sentence describing the picture you made (do not say you cannot make images).' + CLOSE_CTX, model }).catch(() => null)
      try {
        await loadImage(url)
        const res = await caption
        if (res) { const ids = messageIds(res); if (ids.user) userMsg.sid = ids.user }
        this.typing = false
        c.messages.push({ id: uid(), sid: res ? messageIds(res).assistant : null, role: 'assistant', content: (res && replyText(res)) || `Here is your image: “${prompt}”`, images: [url], model, time: Date.now() })
        // also keep it in the Library (source "Generated")
        const lib = useLibrary(); if (!lib.loaded) lib.load()
        lib.addDataUrl(url, prompt.slice(0, 40).replace(/[^\w ]+/g, '').trim().replace(/ +/g, '-') + '.jpg', { source: 'generated', chatId: c.id, notes: 'Created in chat: ' + prompt.slice(0, 100) }).catch(() => {})   // POST /v1/library type image (content = picture link)
      } catch (e) {
        this.typing = false
        c.messages.push({ id: uid(), role: 'assistant', content: '⚠️ ' + e.message, error: true, retryOf: userMsg.id })
      }
      this.busy = false; this.status = ''; c.updated = Date.now(); this.saveCache()
    },

    // asks the API for a reply to userMsg; used by send, resend, continue and edit
    async ask(c, userMsg, { editOf } = {}) {
      c.updated = Date.now(); this.typing = true; this.busy = true; this.stopNow = false; userMsg.failed = false
      await this.ensureModels()
      const model = this.freeModel(c.model)
      if (!model) { this.typing = false; this.busy = false; c.messages.push({ id: uid(), role: 'assistant', content: '⚠️ No free model is available from the server right now.', error: true, retryOf: userMsg.id }); return }
      if (c.model !== model) { c.model = model; updateChatApi(c.id, { model }).catch(() => {}) }
      try {
        // web search / deep research / thinking / file text are added here (only once per message)
        if (userMsg.apiText == null) {
          const prep = await prepareMessage(userMsg.content, userMsg.files || [], userMsg.modes || {}, (t) => (this.status = t))
          userMsg.apiText = prep.apiText; userMsg.sources = prep.sources
          // project chats: the project's instructions + files go along (hidden), like ChatGPT projects
          if (c.projectId) {
            const ctx = this.projectCtx(c.projectId), pname = this.projects.find(p => p.id === c.projectId)?.name || 'this project'
            const extra = [ctx.instructions?.trim() && `Project "${pname}" instructions (always follow):\n${ctx.instructions.trim()}`, ...(ctx.files || []).filter(f => f.text).map(f => `Project file "${f.name}":\n${f.text}`)].filter(Boolean)
            if (extra.length) userMsg.apiText += '\n\n[nyx-context]\n' + extra.join('\n\n') + '\n[/nyx-context]'
          }
        }
        const fit = fitMessage(editOf ? userMsg.content + '\n\n[nyx-context]\n' + languageRule(userMsg.content) + '\n[/nyx-context]' : userMsg.apiText)   // server limit: 4000 characters
        const sendText = fit.text
        if (fit.cut) { userMsg.cut = true; useUi().toast('The attached text was too long, so only the first part was sent (server limit 4000 characters).') }
        let res
        // 429 / "rate limited" = that free model is busy on OpenRouter -> try the next free models (max 3 switches)
        // the model could not answer (rate limited, removed from OpenRouter, "no endpoints", 404/502/503 with
        // "AI could not generate a response") -> try the next free model instead of showing an error
        const busyErr = (e) => e?.status === 429 || (e?.status === 422 && /model/i.test(e?.message || '')) ||
          /rate.?limit|too many requests|could not generate|no endpoints|not a valid model|model.*(not found|unavailable|not available)|provider returned error|upstream/i.test(e?.message || '') ||
          ([404, 500, 502, 503].includes(e?.status) && /model|generate|ai\b/i.test(e?.message || ''))
        const tried = new Set()
        for (let attempt = 0; ; attempt++) {
          const useModel = c.model || model; tried.add(useModel)
          try {
            if (editOf) {
              // PATCH /v1/chat/{chatId}/message/{messageId} with the new text; the server answers with the new reply
              try { res = await editMessageApi(c.id, editOf, { message: sendText, model: useModel }) }
              catch (e) { if (!e.noRoute) throw e; res = await sendMessageApi(c.id, { message: sendText, model: useModel }) }
            } else res = await sendMessageApi(c.id, { message: sendText, model: useModel })
            { const t = stripContext(replyText(res) || ''); if (t.length < 200 && /could not generate a response.*rate.?limit|rate.?limited/i.test(t)) throw Object.assign(new Error(t), { status: 429 }) }
            break
          } catch (e) {
            const next = this.models.find(m => !tried.has(m.id) && !(this.badModels || []).includes(m.id))
            if (!busyErr(e) || !next || attempt >= 3 || this.stopNow) throw (busyErr(e) ? new Error('The free models are not answering right now. Please wait a minute and press Retry, or pick another model.') : e)
            this.status = `${this.models.find(m => m.id === useModel)?.name || 'Model'} is not answering, trying ${next.name}…`
            // a model that failed is skipped for the rest of this visit (it stays out of the menu until refresh)
            this.badModels = [...new Set([...(this.badModels || []), useModel])]
            c.model = next.id; savePick(c.id, next.id); updateChatApi(c.id, { model: next.id }).catch(() => {})
          }
        }
        this.status = ''
        const ids = messageIds(res); if (ids.user) userMsg.sid = ids.user
        // edit API also sends the conversation (e.g. a new title)
        const conv = res?.data?.conversation; if (conv?.title && conv.title !== c.title && conv.title !== 'New Chat') c.title = conv.title
        const full = stripContext(replyText(res))   // never show Nyx's hidden context, even if the AI repeats it
        if (!full) throw new Error('The server saved the message but returned no reply.')
        this.typing = false
        c.messages.push({ id: uid(), sid: ids.assistant, role: 'assistant', content: '', model: c.model || model, sources: userMsg.sources || [], time: Date.now() })
        const r = c.messages[c.messages.length - 1]
        // typing effect: always finished in about 1.5 s, however long the answer is
        const steps = Math.min(60, Math.ceil(full.length / 4)), chunk = Math.ceil(full.length / steps)
        for (let i = 0; i < full.length; i += chunk) { if (this.stopNow) break; r.content = full.slice(0, i + chunk); await sleep(25) }
        r.content = this.stopNow ? r.content : full
      } catch (e) {
        this.typing = false
        if (e.status === 0 || !navigator.onLine) userMsg.failed = true   // connection lost -> "Not sent · Resend"
        else c.messages.push({ id: uid(), role: 'assistant', content: '⚠️ ' + e.message, error: true, model, retryOf: userMsg.id })
      }
      this.busy = false; this.stopNow = false; this.status = ''
      c.updated = Date.now()
      this.saveCache()
    },
    // ■ Stop: finish the current answer where it is (like ChatGPT)
    stop() { if (this.busy) this.stopNow = true },

    // "Resend" after a failed / errored message: drop the error bubble and ask again
    async resend(c, userMsgId) {
      c = this.conversations.find(x => x.id === c.id) || c
      const m = c.messages.find(x => x.id === userMsgId); if (!m || this.busy) return
      c.messages = c.messages.filter(x => x.retryOf !== userMsgId)
      await this.ask(c, m)
    },
    // "Continue": ask the AI to carry on from its last answer
    async continueReply(c) {
      c = this.conversations.find(x => x.id === c.id) || c
      if (this.busy) return
      c.messages.push({ id: uid(), sid: null, role: 'user', content: 'Continue', time: Date.now() })
      await this.ask(c, c.messages[c.messages.length - 1])
    },
    // Edit a message you sent: PATCH it, drop the old answers after it, get a new reply
    async editMessage(c, msgId, text) {
      c = this.conversations.find(x => x.id === c.id) || c
      const i = c.messages.findIndex(x => x.id === msgId); if (i < 0 || this.busy) return
      const m = c.messages[i]
      const oldSid = m.sid || await this.resolveSid(c, m)
      m.content = text; m.edited = true; m.apiText = null; m.modes = {}; m.used = []
      c.messages.splice(i + 1)   // later messages belonged to the old text
      await this.ask(c, m, oldSid ? { editOf: oldSid } : {})
    },
    // DELETE one message (on the server when it has an id there)
    async deleteMessage(c, msgId) {
      c = this.conversations.find(x => x.id === c.id) || c
      const m = c.messages.find(x => x.id === msgId); if (!m) return
      const sid = m.error ? null : (m.sid || await this.resolveSid(c, m))
      if (sid) await deleteMessageApi(c.id, sid)
      else if (!m.error && !m.failed) throw new Error('This message is not saved on the server yet.')
      c.messages = c.messages.filter(x => x.id !== msgId && x.retryOf !== msgId)
      this.saveCache()
    },
    // server id of a message we only have locally: GET /v1/chat/{id}/message and match it by role + text + position
    async resolveSid(c, m) {
      try {
        const list = toList(await listMessagesApi(c.id)).map(mapMsg)
        const mine = c.messages.filter(x => x.role === m.role && !x.error && !x.failed)
        const pos = mine.indexOf(m)
        const same = list.filter(x => x.role === m.role)
        const byText = same.filter(x => x.content.trim() === m.content.trim())
        const hit = byText.length === 1 ? byText[0] : (same[pos] && same[pos].content.trim() === m.content.trim() ? same[pos] : byText.pop())
        if (hit?.sid) m.sid = hit.sid
        return m.sid || null
      } catch { return null }
    },
    // resend every message that failed while offline (called when the connection comes back)
    failedMessages(c) { return (c?.messages || []).filter(m => m.failed) },
    removeFile(id) { this.files = this.files.filter(f => f.id !== id); this.saveCache() }
  }
})
