import { defineStore } from 'pinia'
import { listLibraryApi, saveLibraryApi, deleteLibraryApi, updateLibraryApi, fileUrl } from '../lib/api'
import { hasMore } from '../lib/parse'
import { useUi } from './ui'
import { putBlob, getBlob, delBlob, dataUrlToBlob, blobToDataUrl } from '../lib/fileStore'

// Library (no backend API for files): item details per user in localStorage, file data in IndexedDB.
// item = { id, name, kind, mime, size, source: 'uploaded'|'chat'|'created', folderId, favorite, trashed,
//          created, modified, chatId, content (notes / documents / spreadsheets: text kept inline) }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const userKey = () => { try { const u = JSON.parse(localStorage.getItem('nyx_user')); return 'nyx_library_' + (u?.id ?? u?.email ?? 'x') } catch { return 'nyx_library_x' } }

// file kind from name / mime type
export function kindOf(name = '', mime = '') {
  const ext = (name.split('.').pop() || '').toLowerCase()
  if (mime.startsWith('image/') || /^(png|jpe?g|gif|webp|svg|bmp)$/.test(ext)) return 'image'
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf'
  if (/^(xlsx?|csv|ods|tsv)$/.test(ext) || /spreadsheet|excel|csv/.test(mime)) return 'spreadsheet'
  if (/^(pptx?|odp|key)$/.test(ext) || /presentation|powerpoint/.test(mime)) return 'presentation'
  if (/^(docx?|odt|rtf|txt|md)$/.test(ext) || /word|text\//.test(mime)) return 'document'
  return 'file'
}
export const KINDS = {
  image: { l: 'Images', i: '🖼️' }, document: { l: 'Documents', i: '📄' }, spreadsheet: { l: 'Spreadsheets', i: '📊' },
  presentation: { l: 'Presentations', i: '📽️' }, pdf: { l: 'PDFs', i: '📕' }, note: { l: 'Notes', i: '📝' }, prompt: { l: 'Prompts', i: '💡' }, file: { l: 'Other files', i: '📎' }, folder: { l: 'Folders', i: '📁' }
}
export const fmtSize = (b = 0) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB'

// the saved row inside any answer shape: {data:{id}}, {id}, {data:{library:{id}}}, {item:{id}} …
function findRow(res, depth = 0) {
  if (!res || typeof res !== 'object' || depth > 4) return null
  if (res.id != null && (res.title !== undefined || res.content !== undefined || res.user_id !== undefined)) return res
  for (const k of ['data', 'library', 'item', 'result']) { const r = findRow(res[k], depth + 1); if (r) return r }
  return res.data?.id != null ? res.data : res.id != null ? res : null
}
// API type <-> Library kind
const TYPE_OF = { note: 'text', document: 'text', prompt: 'prompt', image: 'image' }
// ---- what the server accepts (learned from its 422 answers and remembered) ----
// e.g. "The selected type is invalid. Allowed values are: text, or file."  /  "must not be greater than 20000 characters"
const RULES_KEY = 'nyx_lib_rules_v2'   // v2: server takes image / text / prompt
// default = what the server answers today (types text, file; content ≤ 20000); updated automatically if it changes
const rules = (() => { try { return JSON.parse(localStorage.getItem(RULES_KEY)) || { types: ['image', 'text', 'prompt'] } } catch { return { types: ['image', 'text', 'prompt'] } } })()
const saveRules = () => { try { localStorage.setItem(RULES_KEY, JSON.stringify(rules)) } catch {} }
const maxContent = () => rules.max || 20000
// first preferred type the server allows
const PREF = { prompt: ['prompt', 'text'], text: ['text'], image: ['image', 'file', 'text'], file: ['text', 'file'] }
const pickType = (want) => { const ok = rules.types; return ok?.length ? (PREF[want].find(t => ok.includes(t)) || ok[0]) : PREF[want][0] }
function learn(e) {
  const errs = e?.data?.errors || e?.errors || {}, all = [e?.message, ...Object.values(errs).flat()].filter(Boolean).join(' ')
  let changed = false
  const al = all.match(/allowed values are:?\s*([^.]+)/i)
  if (al) { const t = al[1].split(/,|\bor\b/).map(x => x.trim().toLowerCase()).filter(Boolean); if (t.length) { rules.types = t; changed = true } }
  const mx = all.match(/content[^.]*greater than (\d+)/i); if (mx) { rules.max = +mx[1] - 50; changed = true }
  if (/type field is required/i.test(all) && !rules.needType) { rules.needType = true; changed = true }
  if (changed) saveRules(); return changed
}
const kindOfName = (n = '') => /\.pdf$/i.test(n) ? 'pdf' : /\.(png|jpe?g|gif|webp)$/i.test(n) ? 'image' : /\.(xlsx?|csv)$/i.test(n) ? 'spreadsheet' : /\.(pptx?)$/i.test(n) ? 'presentation' : null
// picture -> small JPEG data URL that fits the server's content limit
async function shrinkImage(blob, max) {
  const bmp = await createImageBitmap(blob)
  for (const [side, q] of [[640, .7], [480, .6], [360, .55], [260, .5], [180, .45], [120, .4]]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    const url = c.toDataURL('image/jpeg', q); if (url.length <= max) return url
  }
  return null
}
const KIND_OF = { text: 'note', prompt: 'prompt', image: 'image' }
// the list inside any answer shape ({data:[…]}, {data:{data:[…]}}, {library:[…]}, {data:{libraries:{data:[…]}}} …)
const listOf = (r, depth = 0) => {
  if (Array.isArray(r)) return r
  if (!r || typeof r !== 'object' || depth > 4) return []
  for (const k of ['data', 'items', 'library', 'libraries', 'records', 'results']) { if (Array.isArray(r[k])) return r[k] }
  for (const v of Object.values(r)) { const l = listOf(v, depth + 1); if (l.length && typeof l[0] === 'object' && l[0]?.id != null) return l }
  return []
}
const firstWords = (t = '') => t.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Untitled'
// server row -> Library item (id "s<id>" so it never clashes with local ids)
function fromServer(x) {
  const att = x.attachment_url || x.attachment || x.file_url || x.url || null
  if (att && typeof att === 'string') x = { ...x, content: /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(att) || x.type === 'image' ? att : x.content, _att: att }
  const content = x.content ?? ''
  const kind = /^data:image\//.test(content) || (x._att && (x.type === 'image' || /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(x._att))) ? 'image' : x.type === 'file' ? (kindOfName(x.title) || 'document') : (KIND_OF[x.type] || 'note')
  const t = Date.parse(x.updated_at || x.created_at) || Date.now()
  const it = { id: 's' + x.id, serverId: x.id, name: x.title || firstWords(content), kind, notes: x.notes || '', source: /chat/i.test(x.notes || '') ? 'chat' : 'saved', folderId: null, favorite: false, trashed: false, created: Date.parse(x.created_at) || t, modified: t }
  if (x._att) it.attachmentUrl = fileUrl(x._att)
  if (kind === 'image') Object.assign(it, { mime: 'image/*', imageUrl: fileUrl(x._att) || content, size: content.length })
  else if (x._att) Object.assign(it, { kind: kindOfName(x.title) || 'document', mime: '', caption: content, size: x.attachment_size || 0 })   // file: real file is the attachment
  else Object.assign(it, { mime: 'text/plain', content, size: new Blob([content]).size })
  return it
}

export const useLibrary = defineStore('library', {
  state: () => ({ items: [], urls: {}, loaded: false, quiet: false }),
  getters: {
    // only what the API has (GET /v1/library) + items being saved right now; folders are a local view
    live: s => s.items.filter(i => !i.trashed && (i.kind === 'folder' || (i.serverId != null && i.serverId !== '') || i.syncing)),
    trash: s => s.items.filter(i => i.trashed),
    used: s => s.items.reduce((n, i) => n + (i.size || 0), 0)
  },
  actions: {
    load(server = true) {
      if (this.loaded) return server && this.fetchServer()
      try { this.items = JSON.parse(localStorage.getItem(userKey())) || [] } catch { this.items = [] }
      this.loaded = true
      this.migrateOld()
      if (server) this.fetchServer()
    },
    // GET /v1/library -> server items replace the old copies (local fav / trash / folder kept)
    fetchServer() {   // one GET even if two screens ask at the same time
      if (this._busy) return this._busy
      this._busy = this._fetch().finally(() => setTimeout(() => (this._busy = null), 1500))
      return this._busy
    },
    async _fetch() {
      try {
        // every page of GET /v1/library (Laravel paginate / simplePaginate / plain list)
        const raw = []
        for (let page = 1; page <= 50; page++) { const res = await listLibraryApi(null, page); raw.push(...listOf(res)); if (!hasMore(res, page)) break }
        const seen = new Set(), rows = raw.filter(x => x?.id != null && !seen.has(x.id) && seen.add(x.id)).map(fromServer)
        // items whose POST answer had no id: match them to the list by title
        for (const it of this.items.filter(x => x.serverId === 'saved')) {
          const r = rows.find(r => String(r.name).trim().toLowerCase() === String(it.serverTitle || it.name).trim().toLowerCase() && !this.items.some(o => String(o.serverId) === String(r.serverId)))
          if (r) it.serverId = r.serverId
        }
        const old = new Map(this.items.filter(i => i.serverId != null).map(i => [String(i.serverId), i]))
        const merged = rows.map(r => { const o = old.get(String(r.serverId)); return o ? { ...r, id: o.id, mime: o.mime || r.mime, kind: o.kind || r.kind, favorite: o.favorite, trashed: o.trashed, folderId: o.folderId, name: o.renamed ? o.name : r.name, renamed: o.renamed } : r })
        // never drop what is already in the Library: items the server list did not return (other page, different
        // answer shape, still processing…) stay. Only "Delete forever" removes an item.
        const got = new Set(rows.map(r => String(r.serverId)))
        this.items = [...merged, ...this.items.filter(i => i.serverId == null || !got.has(String(i.serverId)))]
        this.save(); this.apiError = ''
        this.syncLocal()
      } catch (e) { this.apiError = e.message }
    },
    // POST /v1/library { title, type, content, notes }
    // POST /v1/library { title, content, type, notes }
    async push(item, notes, override) {
      if (item.serverId != null || item.kind === 'folder') return
      const it = this.items.find(x => x.id === item.id) || item
      it.syncing = true
      try {
        let res, tries = 0
        while (true) {
          const body = await this.bodyFor(it, notes, override)
          try { res = await saveLibraryApi(body); break }
          catch (e) { if (e.status === 422 && tries++ < 2 && learn(e)) continue; throw e }   // learn the rule, send again
        }
        const row = findRow(res)
        it.serverId = row?.id ?? 'saved'; it.serverTitle = it.name; it.pushError = ''
        it.serverMsg = res?.message || res?.data?.message || 'Saved'
        console.info('[API] POST /v1/library ->', res)
        if (!this.quiet) useUi().toast(`☁️ ${it.name}: ${it.serverMsg}${row?.id != null ? ' (id ' + row.id + ')' : ''}`)
        this.save(); return it
      } catch (e) {
        it.pushError = e.message; this.save()
        if (!this.quiet) useUi().toast(`Library save failed for “${it.name}”: ${e.message}`, 'error')
        throw e
      } finally { it.syncing = false }
    },
    // { title, content, attachment, notes }: text items send their text, files send the file itself
    async bodyFor(it, notes) {
      const note = notes || it.notes || 'Saved from Nyx Library'
      if (it.content != null && it.kind !== 'image') return { title: it.name, content: it.content, notes: note, type: rules.needType ? (it.kind === 'prompt' ? 'prompt' : 'text') : undefined }
      const blob = await getBlob(it.id).catch(() => null)
      const file = blob ? new File([blob], it.name || 'file', { type: blob.type || it.mime || 'application/octet-stream' }) : null
      return { title: it.name, content: it.caption || it.name, attachment: file, notes: note, type: rules.needType ? (it.kind === 'image' ? 'image' : 'text') : undefined }
    },
    // ---- API only: Delete / Rename / Edit wait for the server, then change the screen ----
    // DELETE /v1/library/{id}
    async deleteItem(id) {
      const i = this.items.find(x => x.id === id); if (!i) return
      if (i.kind === 'folder') { for (const x of this.descendants(id).filter(x => x !== i)) await this.deleteItem(x.id); this.items = this.items.filter(x => x !== i); return this.save() }
      if (i.serverId != null && await this.ensureServerId(i) !== 'saved') {
        const res = await deleteLibraryApi(i.serverId)   // error -> thrown, item stays
        console.info('[API] DELETE /v1/library/' + i.serverId, '->', res); useUi().toast(`🗑️ ${i.name}: ${res?.message || 'Deleted'}`)
      }
      await delBlob(i.id).catch(() => {}); this.items = this.items.filter(x => x !== i); this.save()
    },
    // PATCH /v1/library/{id} { title, content }
    async saveEdit(id, { name, content }) {
      const i = this.items.find(x => x.id === id); if (!i) return
      if (i.kind === 'folder' || i.serverId == null) { this.update(id, content === undefined ? { name, renamed: true } : { name, content }); return }
      if (await this.ensureServerId(i) === 'saved') throw new Error('The server did not return an id for this item')
      const body = { title: name ?? i.name }; if (content !== undefined) body.content = content; else if (i.content != null) body.content = i.content
      const res = await updateLibraryApi(i.serverId, body)   // error -> thrown, nothing changes
      console.info('[API] PATCH /v1/library/' + i.serverId, '->', res)
      Object.assign(i, { name: body.title, renamed: true, modified: Date.now(), serverMsg: res?.message || 'Updated' })
      if (content !== undefined) { i.content = content; i.size = new Blob([content || '']).size }
      this.save(); useUi().toast(`☁️ ${i.name}: ${i.serverMsg}`)
    },
    // DELETE /v1/library/{id} for items saved on the server
    async removeServer(i) {
      if (i.serverId == null) return
      if (await this.ensureServerId(i) === 'saved') return
      try { const res = await deleteLibraryApi(i.serverId); console.info('[API] DELETE /v1/library/' + i.serverId, '->', res); useUi().toast(`🗑️ ${i.name}: ${res?.message || 'Deleted from server'}`) }
      catch (e) { if (e.status !== 404) { useUi().toast('Server delete failed: ' + e.message, 'error'); throw e } }
    },
    // items made before the API existed / that failed: POST them now (one at a time, max 20 per visit)
    async syncLocal() {
      const todo = this.items.filter(i => i.serverId == null && !i.trashed && i.kind !== 'folder' && !i.syncing).slice(0, 20)
      if (!todo.length) return
      this.quiet = true; let ok = 0
      for (const i of todo) { try { await this.push(i, i.source === 'chat' ? 'Saved from chat session' : undefined, await this.contentFor(i)); ok++ } catch {} }
      this.quiet = false
      if (ok) useUi().toast(`☁️ ${ok} Library item${ok > 1 ? 's' : ''} saved to the server`)
    },
    // what goes in "content" for an item
    async contentFor(i) {
      if (i.content != null) return i.content
      if (i.kind === 'image') return undefined
      const b = await getBlob(i.id); if (!b) return ''
      return /^text\/|json|xml|csv|javascript/.test(b.type || '') ? await b.text() : await blobToDataUrl(b)
    },
    // save text from a chat message: user text = prompt, AI reply = text
    async saveFromChat(content, type, title) {
      const it = this.create(type === 'prompt' ? 'prompt' : 'note', title || firstWords(content), content, null, true)
      it.source = 'chat'
      try { await this.push(it, 'Saved from chat session') } catch (e) { this.items = this.items.filter(x => x !== it); this.save(); throw e }
      return it
    },
    save() { try { localStorage.setItem(userKey(), JSON.stringify(this.items)) } catch {} },
    // files attached in chats before the Library existed (stored as data-URLs in the chat cache)
    async migrateOld() {
      try {
        const c = JSON.parse(localStorage.getItem('nyx_cache_' + userKey().slice('nyx_library_'.length)))
        for (const f of c?.files || []) if (f.url && !this.items.some(i => i.legacyId === f.id)) await this.addDataUrl(f.url, f.name, { source: 'chat', chatId: f.chatId, legacyId: f.id })
      } catch {}
    },

    async addBlob(blob, name, extra = {}) {
      if (extra.source === 'chat') {
        const same = this.items.find(i => !i.trashed && i.name === (name || 'file') && i.size === blob.size)
        if (same) return same
      }
      const id = uid(), now = Date.now()
      await putBlob(id, blob)
      const item = { id, name: name || 'file', kind: kindOf(name, blob.type), mime: blob.type, size: blob.size, source: 'uploaded', folderId: null, favorite: false, trashed: false, created: now, modified: now, ...extra }
      this.items.unshift(item); this.save()
      const live = this.items[0]
      // POST /v1/library for every new file: picture -> type image (base64 / link), text file -> its text, other file -> base64
      if (!extra.legacyId) (async () => {
        if (item.kind === 'image') return this.push(live, extra.notes)
        const isText = /^text\/|json|xml|csv|javascript/.test(blob.type || '') || /\.(txt|md|csv|json|js|ts|py|php|html|css|xml|sql|log)$/i.test(name || '')
        const content = isText ? await blob.text() : await this.dataUrl(live)
        return this.push(live, extra.notes, content)
      })().catch(e => { live.pushError = e.message })
      return live
    },
    async addFiles(fileList, folderId = null) { const out = []; for (const f of fileList) out.push(await this.addBlob(f, f.name, { folderId })); return out },
    async addDataUrl(url, name, extra) { return this.addBlob(await dataUrlToBlob(url), name, extra) },
    // note / document / spreadsheet made inside Nyx (text kept in the item)
    create(kind, name, content = '', folderId = null, noPush = false) {
      const now = Date.now(), item = { id: uid(), name, kind, mime: 'text/plain', size: new Blob([content]).size, source: 'created', folderId, favorite: false, trashed: false, created: now, modified: now, content }
      this.items.unshift(item); this.save()
      const live = this.items[0]
      if (!noPush && TYPE_OF[kind]) this.push(live).catch(e => { live.pushError = e.message })   // text / prompt -> POST /v1/library
      return live
    },
    createFolder(name, parentId = null) { return this.create('folder', name || 'New folder', '', parentId) },
    update(id, patch) {
      const i = this.items.find(x => x.id === id); if (!i) return
      Object.assign(i, patch, { modified: Date.now() })
      if ('content' in patch) i.size = new Blob([patch.content || '']).size
      this.save()
      // saved on the server -> PATCH /v1/library/{id} { title, content }

    },
    // the POST answer had no id -> look the item up in GET /v1/library (same title)
    async ensureServerId(i) {
      if (i.serverId !== 'saved') return i.serverId
      try {
        // all pages of GET /v1/library
        const rows = []
        for (let page = 1; page <= 20; page++) { const res = await listLibraryApi(null, page); rows.push(...listOf(res)); if (!hasMore(res, page)) break }
        const taken = new Set(this.items.map(x => String(x.serverId)))
        const free = rows.filter(x => x?.id != null && !taken.has(String(x.id)))
        const norm = (t) => String(t || '').trim().toLowerCase()
        const want = [i.serverTitle, i.name].map(norm)
        // same title, else same content (never guess – a wrong id would change another item)
        const row = free.filter(x => want.includes(norm(x.title))).pop()
          || (i.content != null && free.filter(x => x.content === i.content).pop())
        if (row?.id != null) { i.serverId = row.id; this.save() }
        else console.warn('[Library] could not find this item in GET /v1/library', i.name, rows)
      } catch (e) { console.warn('[Library] GET /v1/library failed', e.message) }
      return i.serverId
    },
    async patchServer(i) {
      if (await this.ensureServerId(i) === 'saved') return useUi().toast('The server did not send an id for this item, so it cannot be updated', 'error')
      const body = { title: i.name }
      if (i.content != null) body.content = i.content   // text / note / prompt; files keep their attachment
      i.syncing = true
      try {
        const res = await updateLibraryApi(i.serverId, body)
        i.serverMsg = res?.message || 'Updated'; i.pushError = ''; console.info('[API] PATCH /v1/library/' + i.serverId, '->', res)
        useUi().toast(`☁️ ${i.name}: ${i.serverMsg}`)
      } catch (e) { i.pushError = e.message; useUi().toast('Server update failed: ' + e.message, 'error') }
      finally { i.syncing = false; this.save() }
    },
    rename(id, name) { this.update(id, { name, renamed: true }) },
    toggleFav(id) { const i = this.items.find(x => x.id === id); if (i) { i.favorite = !i.favorite; this.save() } },
    // moving does not count as a change of the file itself, so "Modified" stays the same
    move(id, folderId) { const i = this.items.find(x => x.id === id); if (i) { i.folderId = folderId; this.save() } },
    // Trash: soft delete (folder takes its contents with it), restore, delete forever
    // Move to trash -> DELETE /v1/library/{id} right away (the copy stays in this browser's Trash)
    async toTrash(id) {
      for (const x of this.descendants(id)) { x.trashed = true; if (x.serverId != null) { await this.ensureServerId(x); await this.removeServer(x).then(() => { x.serverId = null }).catch(() => {}) } }
      this.save()
    },
    // Restore -> saved on the server again (POST)
    restore(id) { for (const x of this.descendants(id)) { x.trashed = false; if (x.serverId == null && x.kind !== 'folder') this.push(x, x.notes).catch(() => {}) } const i = this.items.find(x => x.id === id); if (i?.folderId && !this.items.some(f => f.id === i.folderId && !f.trashed)) i.folderId = null; this.save() },
    async destroy(id) { for (const x of this.descendants(id)) await this.removeServer(x).catch(() => {})
      for (const x of this.descendants(id)) { await delBlob(x.id).catch(() => {}); if (this.urls[x.id]) URL.revokeObjectURL(this.urls[x.id]); delete this.urls[x.id] } const ids = new Set(this.descendants(id).map(x => x.id)); this.items = this.items.filter(x => !ids.has(x.id)); this.save() },
    async emptyTrash() { for (const i of [...this.trash]) if (this.items.includes(i)) await this.destroy(i.id) },
    // the item itself + everything inside it (for folders)
    descendants(id) {
      const out = [], root = this.items.find(x => x.id === id); if (!root) return out
      const stack = [root]
      while (stack.length) { const x = stack.pop(); out.push(x); if (x.kind === 'folder') this.items.filter(c => c.folderId === x.id).forEach(c => stack.push(c)) }
      return out
    },

    // object URL for previews / downloads (loaded from IndexedDB once)
    // picture data for <CanvasImg> (no blob: URL -> no Network row)
    async blobFor(item) {
      return (await getBlob(item.id)) || item.imageUrl || null
    },
    async urlFor(item) {
      if (item.imageUrl) return item.imageUrl
      if (item.attachmentUrl && !(await getBlob(item.id).catch(() => null))) return fileUrl(item.attachmentUrl)
      if (item.content != null && item.kind !== 'folder') return URL.createObjectURL(new Blob([item.content], { type: item.kind === 'spreadsheet' ? 'text/csv' : 'text/plain' }))
      if (this.urls[item.id]) return this.urls[item.id]
      const b = await getBlob(item.id); if (!b) return null
      return (this.urls[item.id] = URL.createObjectURL(b))
    },
    async dataUrl(item) {
      if (item.imageUrl) return item.imageUrl
      if (item.content != null) return 'data:text/plain;charset=utf-8,' + encodeURIComponent(item.content)
      const b = await getBlob(item.id); return b ? blobToDataUrl(b) : null
    },
    async download(item) {
      const url = await this.urlFor(item); if (!url) return
      const ext = item.content != null && !/\.\w+$/.test(item.name) ? (item.kind === 'spreadsheet' ? '.csv' : '.txt') : ''
      const a = document.createElement('a'); a.href = url; a.download = item.name + ext; a.click()
    }
  }
})
