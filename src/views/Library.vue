<template>
  <div class="lib page-wrap" @dragover.prevent="drag = true" @dragleave.self="drag = false" @drop.prevent="drop">
    <!-- header: title + toolbar -->
    <div class="head">
      <div class="ttl">
        <button v-if="view === 'trash'" class="trash-back" title="Back to Library" @click="view = 'all'; q = ''">← <span>Library</span></button>
        <h1 class="page-title">{{ view === 'trash' ? 'Trash' : 'Library' }}</h1>
      </div>
      <div class="tools" v-click-out="() => (menu = null)">
        <div class="dd">
          <button class="tb" :class="{ on: menu === 'filter' || filterCount }" data-tip="Filter" @click="toggle('filter')"><Icon name="filter"/><b v-if="filterCount" class="badge">{{ filterCount }}</b></button>
          <transition name="drop"><div v-if="menu === 'filter'" class="pop left">
            <p class="ph">File type</p>
            <button v-for="k in typeKeys" :key="k" :class="{ sel: f.types.includes(k) }" @click="flip(f.types, k)"><span>{{ KINDS[k].i }}</span>{{ KINDS[k].l }}<em v-if="f.types.includes(k)">✓</em></button>
            <div class="sep"></div>
            <p class="ph">Source</p>
            <button v-for="s in sources" :key="s.k" :class="{ sel: f.sources.includes(s.k) }" @click="flip(f.sources, s.k)"><span>{{ s.i }}</span>{{ s.l }}<em v-if="f.sources.includes(s.k)">✓</em></button>
            <template v-if="filterCount"><div class="sep"></div><button class="clr" @click="f.types = []; f.sources = []">Clear filters</button></template>
          </div></transition>
        </div>
        <button class="tb" :class="{ on: layout === 'grid' }" data-tip="Grid" @click="setLayout('grid')"><Icon name="grid"/></button>
        <button class="tb" :class="{ on: layout === 'list' }" data-tip="List" @click="setLayout('list')"><Icon name="list"/></button>
        <div class="search"><Icon name="search" :size="17"/><input v-model="q" placeholder="Search library" /><button v-if="q" class="x" @click="q = ''">✕</button></div>
        <div class="dd" v-if="view !== 'trash'">
          <button class="newb" @click="toggle('new')">New <Icon name="chevron" :size="15"/></button>
          <transition name="drop"><div v-if="menu === 'new'" class="pop right">
            <p class="ph">Create new</p>
            <button @click="newDoc('note')"><span>📝</span>Note</button>
            <button @click="newDoc('prompt')"><span>💡</span>Prompt</button>
            <button @click="aiCreate('image')"><span>🖼️</span>Image<small>with AI</small></button>
            <button @click="newDoc('document')"><span>📄</span>Document</button>
            <button @click="newDoc('spreadsheet')"><span>📊</span>Spreadsheet</button>
            <button @click="aiCreate('presentation')"><span>📽️</span>Presentation<small>with AI</small></button>
            <button @click="ask('folder')"><span>📁</span>Folder</button>
            <div class="sep"></div>
            <button @click="pick"><span>⬆️</span>Upload files</button>
          </div></transition>
        </div>
        <div class="dd">
          <button class="tb" :class="{ on: menu === 'set' }" data-tip="Settings" @click="toggle('set')"><Icon name="sliders"/></button>
          <transition name="drop"><div v-if="menu === 'set'" class="pop right">
            <p class="ph">Manage</p>
            <button @click="storage = true; menu = null"><span>☁️</span>Storage<small>{{ fmtSize(lib.used) }}</small></button>

          </div></transition>
        </div>
      </div>
    </div>

    <!-- tabs -->
    <div v-if="view !== 'trash'" class="tabs">
      <button v-for="t in tabs" :key="t.k" :class="{ on: view === t.k }" @click="view = t.k; folder = null">{{ t.l }}</button>
    </div>
    <div v-else class="trashbar"><span>Items in Trash can be restored or deleted forever.</span><button v-if="lib.trash.length" class="danger" @click="emptyTrash">Empty trash</button></div>

    <!-- folder path -->
    <div v-if="folder" class="crumbs">
      <a @click="folder = null">Library</a>
      <template v-for="c in crumbs" :key="c.id"><span>›</span><a @click="folder = c.id">{{ c.name }}</a></template>
    </div>

    <!-- LIST -->
    <div v-if="layout === 'list' && rows.length" class="table">
      <div class="tr th"><span>Name</span><span class="hide-sm">Modified</span><span class="hide-sm">Size</span><span></span></div>
      <transition-group name="li">
        <div v-for="i in pageRows" :key="i.id" class="tr" @dblclick="open(i)" @click="isTouch && open(i)">
          <span class="nm" @click.stop="open(i)"><i class="fi" :class="i.kind"><CanvasImg v-if="i.kind === 'image' && thumbs[i.id]" :src="thumbs[i.id]" alt="" /><template v-else>{{ icon(i) }}</template></i><b>{{ i.name }}</b><em v-if="i.favorite" class="star">★</em><i v-if="i.kind !== 'folder'" class="sync" :class="{ ok: i.serverId != null, bad: i.pushError, run: i.syncing }" :data-tip="i.syncing ? 'Saving…' : i.serverId != null ? (i.serverMsg || 'Saved on server') : i.pushError ? 'Not saved: ' + i.pushError : 'Only in this browser'">{{ i.syncing ? '⏳' : i.serverId != null ? '☁️' : i.pushError ? '⚠️' : '' }}</i></span>
          <span class="hide-sm muted">{{ when(i.modified) }}</span>
          <span class="hide-sm muted">{{ i.kind === 'folder' ? count(i.id) + ' items' : fmtSize(i.size) }}</span>
          <span class="act"><ItemMenu :item="i" /></span>
        </div>
      </transition-group>
    </div>

    <!-- GRID -->
    <transition-group v-if="layout === 'grid' && rows.length" name="gr" tag="div" class="grid">
      <div v-for="i in pageRows" :key="i.id" class="card gi" :class="'k-' + i.kind" @click="open(i)">
        <!-- ChatGPT-style card: pictures fill the whole card, other files get a title bar + big icon / text preview -->
        <div v-if="i.kind !== 'image'" class="ghead"><span class="gico">{{ icon(i) }}</span><b>{{ i.name }}</b><em v-if="i.favorite" class="star">★</em><i class="sync" :data-tip="i.serverId != null ? (i.serverMsg || 'Saved on server') : i.pushError ? 'Not saved: ' + i.pushError : 'Only in this browser'">{{ i.syncing ? '⏳' : i.serverId != null ? '☁️' : i.pushError ? '⚠️' : '' }}</i></div>
        <div class="thumb" :class="i.kind">
          <CanvasImg v-if="i.kind === 'image' && thumbs[i.id]" :src="thumbs[i.id]" alt="" />
          <pre v-else-if="i.content != null && i.kind !== 'folder'">{{ i.content.slice(0, 600) }}</pre>
          <span v-else class="big">{{ icon(i) }}<small v-if="i.kind === 'pdf'">PDF</small><small v-else-if="i.kind === 'folder'">{{ count(i.id) }} items</small></span>
        </div>
        <div class="gm"><div class="gt"><b>{{ i.name }}</b><small>{{ i.kind === 'folder' ? count(i.id) + ' items' : when(i.modified) + ' · ' + fmtSize(i.size) }}</small></div><ItemMenu :item="i" @click.stop /></div>
      </div>
    </transition-group>

    <!-- pagination -->
    <div v-if="pages > 1" class="pager">
      <button :disabled="pg === 1" @click="pg--">‹ Prev</button>
      <button v-for="n in pageNums" :key="n" :class="{ on: n === pg, dots: n === '…' }" :disabled="n === '…'" @click="n !== '…' && (pg = n)">{{ n }}</button>
      <button :disabled="pg === pages" @click="pg++">Next ›</button>
      <small>{{ (pg - 1) * PER + 1 }}–{{ Math.min(pg * PER, rows.length) }} of {{ rows.length }}</small>
    </div>
    <div v-if="!rows.length" class="empty card">
      <div>{{ view === 'trash' ? '🗑️' : q || filterCount ? '🔍' : '📭' }}</div>
      <h3>{{ view === 'trash' ? 'Trash is empty' : q || filterCount ? 'Nothing matches' : folder ? 'This folder is empty' : 'Your library is empty' }}</h3>
      <p v-if="view !== 'trash' && !q && !filterCount">Upload files, create a note, or drop files anywhere on this page. Files you attach in chats show up here too.</p>
      <button v-if="view !== 'trash' && !q && !filterCount" class="newb" style="margin:14px auto 0" @click="pick">⬆️ Upload files</button>
    </div>

    <input ref="fileIn" type="file" multiple hidden @change="upload($event.target.files); $event.target.value = ''" />
    <div v-if="drag" class="dropzone" @dragleave="drag = false"><div>⬆️<b>Drop files to upload</b><small>{{ folder ? 'into ' + crumbs.at(-1)?.name : 'to your library' }}</small></div></div>

    <!-- editor: note / document / spreadsheet -->
    <div v-if="editor" class="modal-bg" @click.self="closeEditor">
      <div class="card modal ed" :class="{ wide: editor.kind === 'spreadsheet' }">
        <div class="mtop"><input v-model="editor.name" class="title" placeholder="Untitled" /><button class="xbtn" title="Close" @click="closeEditor">✕</button></div>
        <textarea v-if="editor.kind !== 'spreadsheet'" v-model="editor.content" class="body" :placeholder="editor.kind === 'note' ? 'Write a note…' : editor.kind === 'prompt' ? 'Write a prompt you want to reuse…' : 'Start writing…'"></textarea>
        <div v-else class="sheet">
          <table><tbody>
            <tr><th></th><th v-for="(c, ci) in sheet[0]" :key="ci">{{ String.fromCharCode(65 + ci) }}</th></tr>
            <tr v-for="(r, ri) in sheet" :key="ri"><th>{{ ri + 1 }}</th><td v-for="(c, ci) in r" :key="ci"><input v-model="sheet[ri][ci]" /></td></tr>
          </tbody></table>
          <div class="sb"><button @click="sheet.push(sheet[0].map(() => ''))">＋ Row</button><button @click="sheet.forEach(r => r.push(''))">＋ Column</button></div>
        </div>
        <div class="ef"><small>{{ editor.id ? 'Saved ' + when(lib.items.find(x => x.id === editor.id)?.modified) : 'New ' + KINDS[editor.kind].l.replace(/s$/, '').toLowerCase() }}</small>
          <button class="btn btn-ghost" @click="closeEditor">Cancel</button><button class="btn btn-primary" @click="saveEditor">Save</button></div>
      </div>
    </div>

    <!-- preview -->
    <div v-if="preview" class="modal-bg" @click.self="closePreview">
      <div class="card modal pv">
        <div class="pvh"><b>{{ preview.item.name }}</b><button class="tb" data-tip="Download" @click="lib.download(preview.item)"><Icon name="download"/></button><button class="tb" @click="closePreview">✕</button></div>
        <CanvasImg v-if="preview.item.kind === 'image'" :src="preview.blob" fit="contain" alt="" />
        <iframe v-else-if="preview.item.kind === 'pdf' && preview.url" :src="preview.url"></iframe>
        <div v-else-if="preview.item.kind === 'pdf'" class="nofile">📕<b>This file is not available here</b><small>The server did not send a link to the file.</small></div>
        <div v-else class="nopv"><span>{{ icon(preview.item) }}</span><p>No preview for this file type.</p><button class="btn btn-primary" @click="lib.download(preview.item)">Download · {{ fmtSize(preview.item.size) }}</button></div>
      </div>
    </div>

    <!-- small dialogs: folder name / rename / move -->
    <div v-if="dialog" class="modal-bg" @click.self="dialog = null">
      <form class="card modal small" @submit.prevent="dialogOk">
        <div class="mtop"><h3>{{ dialog.title }}</h3><button type="button" class="xbtn" title="Close" @click="dialog = null">✕</button></div>
        <input v-if="dialog.type !== 'move'" v-model="dialog.value" class="input" v-focus />
        <div v-else class="folders">
          <button type="button" :class="{ sel: dialog.value === null }" @click="dialog.value = null">📚 Library (top level)</button>
          <button v-for="fd in movable" :key="fd.id" type="button" :class="{ sel: dialog.value === fd.id }" @click="dialog.value = fd.id">📁 {{ fd.name }}</button>
        </div>
        <div class="df"><button type="button" class="btn btn-ghost" @click="dialog = null">Cancel</button><button class="btn btn-primary">{{ dialog.ok }}</button></div>
      </form>
    </div>

    <!-- storage -->
    <div v-if="storage" class="modal-bg" @click.self="storage = false">
      <div class="card modal small">
        <div class="mtop"><h3>☁️ Storage</h3><button class="xbtn" title="Close" @click="storage = false">✕</button></div>
        <p class="muted">Library files are kept in this browser (the server has no file storage API).</p>
        <div class="used"><b>{{ fmtSize(lib.used) }}</b> used<span v-if="quota"> of about {{ fmtSize(quota) }}</span></div>
        <div class="bar"><i v-for="s in usage" :key="s.k" :style="{ width: (quota ? s.size / quota : s.size / Math.max(lib.used, 1)) * 100 + '%', background: s.c }"></i></div>
        <div class="legend"><span v-for="s in usage" :key="s.k"><i :style="{ background: s.c }"></i>{{ KINDS[s.k].l }} · {{ fmtSize(s.size) }}</span></div>
        <div class="df"><button class="btn btn-ghost" @click="view = 'trash'; storage = false">Open trash ({{ lib.trash.length }})</button><button class="btn btn-primary" @click="storage = false">Done</button></div>
      </div>
    </div>
  </div>
</template>

<script setup>
import CanvasImg from '../components/CanvasImg.vue'
import { ref, reactive, computed, watch, onMounted, onUnmounted, defineComponent, h, Teleport } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { useLibrary, KINDS, fmtSize } from '../store/library'
import { useUi } from '../store/ui'
import { cs } from '../store/composer'

const lib = useLibrary(), ui = useUi(), route = useRoute(), router = useRouter()
lib.load()   // GET /v1/library every time the Library opens

// ---- view state ----
const tabs = [{ k: 'recent', l: 'Suggested' }, { k: 'favorites', l: 'Favorites' }, { k: 'folders', l: 'Folders' }, { k: 'images', l: 'Images' }, { k: 'prompts', l: 'Prompts' }, { k: 'texts', l: 'Text' }, { k: 'all', l: 'All' }]
const tabFromQuery = { all: 'all', image: 'images', file: 'all', images: 'images' }
const view = ref(tabFromQuery[route.query.tab] || 'all')
watch(() => route.query.tab, t => { view.value = tabFromQuery[t] || 'all'; folder.value = null })
const folder = ref(null), q = ref(''), menu = ref(null), drag = ref(false), storage = ref(false)
const layout = ref((() => { try { return localStorage.getItem('nyx_lib_layout') || 'grid' } catch { return 'grid' } })())
const setLayout = (l) => { layout.value = l; try { localStorage.setItem('nyx_lib_layout', l) } catch {} }
const toggle = (k) => (menu.value = menu.value === k ? null : k)
const isTouch = typeof window !== 'undefined' && matchMedia('(hover: none)').matches
const vClickOut = { mounted(el, b) { el._h = e => !el.contains(e.target) && b.value(); document.addEventListener('click', el._h) }, unmounted(el) { document.removeEventListener('click', el._h) } }
const vFocus = { mounted: el => { el.focus(); el.select?.() } }

// ---- filter ----
const typeKeys = ['image', 'note', 'prompt', 'document', 'spreadsheet', 'presentation', 'pdf']
const sources = [{ k: 'uploaded', l: 'Uploaded', i: '⬆️' }, { k: 'generated', l: 'Generated', i: '🪄' }, { k: 'created', l: 'Created in Nyx', i: '✏️' }, { k: 'chat', l: 'From chats', i: '💬' }, { k: 'saved', l: 'Saved on server', i: '☁️' }]
const f = reactive({ types: [], sources: [] })
const filterCount = computed(() => f.types.length + f.sources.length)
const flip = (arr, k) => { const i = arr.indexOf(k); i < 0 ? arr.push(k) : arr.splice(i, 1) }

// ---- rows shown ----
const rows = computed(() => {
  let list = view.value === 'trash' ? lib.trash : lib.live
  const text = q.value.trim().toLowerCase()
  if (text) list = list.filter(i => i.name.toLowerCase().includes(text) || (i.content || '').toLowerCase().includes(text))   // search everywhere
  else if (view.value !== 'trash') {
    if (folder.value) list = list.filter(i => i.folderId === folder.value)
    else if (view.value === 'recent') list = list.filter(i => i.kind !== 'folder').sort((a, b) => b.modified - a.modified).slice(0, 20)
    else if (view.value === 'favorites') list = list.filter(i => i.favorite)
    else if (view.value === 'folders') list = list.filter(i => i.kind === 'folder' && !i.folderId)
    else if (view.value === 'images') list = list.filter(i => i.kind === 'image')
    else if (view.value === 'prompts') list = list.filter(i => i.kind === 'prompt')
    else if (view.value === 'texts') list = list.filter(i => ['note', 'document'].includes(i.kind) || (i.content != null && !['prompt', 'folder', 'spreadsheet'].includes(i.kind)))
    else list = list.filter(i => !i.folderId)
  }
  if (f.types.length) list = list.filter(i => f.types.includes(i.kind))
  if (f.sources.length) list = list.filter(i => f.sources.includes(i.source))
  // folders first, then newest
  return [...list].sort((a, b) => (b.kind === 'folder') - (a.kind === 'folder') || (view.value === 'recent' ? 0 : b.modified - a.modified))
})
const crumbs = computed(() => { const out = []; let id = folder.value; while (id) { const x = lib.items.find(i => i.id === id); if (!x) break; out.unshift(x); id = x.folderId } return out })
const count = (id) => lib.live.filter(i => i.folderId === id).length
const icon = (i) => KINDS[i.kind]?.i || '📎'
const when = (ms) => { if (!ms) return ''; const d = new Date(ms), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) }

// image thumbnails for the grid
const thumbs = reactive({})
watch(() => rows.value.filter(i => i.kind === 'image').map(i => i.id).join(), async () => { for (const i of rows.value) if (i.kind === 'image' && !thumbs[i.id]) thumbs[i.id] = await lib.blobFor(i) }, { immediate: true })

// ---- upload ----
const fileIn = ref(null)
const pick = () => { menu.value = null; fileIn.value.click() }
async function upload(files) {
  if (!files?.length) return
  try { const added = await lib.addFiles([...files], folder.value); ui.toast(added.length === 1 ? `Uploaded “${added[0].name}”` : `Uploaded ${added.length} files`) }
  catch (e) { ui.toast('Upload failed: ' + (e.message || e), 'error') }
}
function drop(e) { drag.value = false; if (view.value !== 'trash') upload(e.dataTransfer.files) }

// ---- open / preview / edit ----
const preview = ref(null), editor = ref(null), sheet = ref([])
async function open(i) {
  if (view.value === 'trash') return
  if (i.kind === 'folder') { folder.value = i.id; q.value = ''; return }
  if (i.content != null) return edit(i)
  const url = await lib.urlFor(i)
  if (!url) return ui.toast('This file is no longer stored in this browser', 'error')
  preview.value = { item: i, url, blob: i.kind === 'image' ? await lib.blobFor(i) : null }
}
const closePreview = () => (preview.value = null)
// ---- pagination: 24 items per page (list + grid) ----
const PER = 24, pg = ref(1)
const pages = computed(() => Math.max(1, Math.ceil(rows.value.length / PER)))
const pageRows = computed(() => rows.value.slice((pg.value - 1) * PER, pg.value * PER))
const pageNums = computed(() => { const n = pages.value, c = pg.value, out = []; for (let i = 1; i <= n; i++) if (i === 1 || i === n || Math.abs(i - c) <= 1) out.push(i); else if (out[out.length - 1] !== '…') out.push('…'); return out })
watch([view, folder, q, () => f.types.length, () => f.sources.length, layout], () => (pg.value = 1))
watch(pages, n => { if (pg.value > n) pg.value = n })
const parseCsv = (t) => { const r = (t || '').split(/\r?\n/).map(l => l.split(',')); const w = Math.max(4, ...r.map(x => x.length)); const rows = r.length < 6 ? [...r, ...Array(6 - r.length).fill(0).map(() => [])] : r; return rows.map(x => [...x, ...Array(w - x.length).fill('')]) }
function newDoc(kind) { menu.value = null; editor.value = { id: null, kind, name: '', content: '' }; if (kind === 'spreadsheet') sheet.value = parseCsv('') }
function edit(i) { editor.value = { id: i.id, kind: i.kind, name: i.name, content: i.content }; if (i.kind === 'spreadsheet') sheet.value = parseCsv(i.content) }
async function saveEditor() {
  const e = editor.value
  const content = e.kind === 'spreadsheet' ? sheet.value.map(r => r.join(',')).join('\n').replace(/(,*\n)+$/, '') : e.content
  const name = e.name.trim() || 'Untitled ' + KINDS[e.kind].l.replace(/s$/, '').toLowerCase()
  if (e.id) { try { await lib.saveEdit(e.id, { name, content }) } catch (err) { return ui.toast('Not saved: ' + err.message, 'error') } } else lib.create(e.kind, name, content, folder.value)
  ui.toast('Saved'); editor.value = null
}
const closeEditor = () => (editor.value = null)
// Image / Presentation are made by the AI: open a new chat with the request ready to send
function aiCreate(kind) { menu.value = null; cs.text = kind === 'image' ? 'Create an image of ' : 'Create a presentation about '; if (kind === 'image') cs.image = true; router.push('/chat') }

// ---- dialogs ----
const dialog = ref(null)
const movable = computed(() => { if (dialog.value?.type !== 'move') return []; const banned = new Set(lib.descendants(dialog.value.item.id).map(x => x.id)); return lib.live.filter(x => x.kind === 'folder' && !banned.has(x.id)) })
function ask(type, item) {
  menu.value = null
  if (type === 'folder') dialog.value = { type, title: 'New folder', value: 'New folder', ok: 'Create' }
  if (type === 'rename') dialog.value = { type, item, title: 'Rename', value: item.name, ok: 'Rename' }
  if (type === 'move') dialog.value = { type, item, title: `Move “${item.name}” to`, value: item.folderId ?? null, ok: 'Move' }
}
async function dialogOk() {
  const d = dialog.value
  if (d.type === 'folder') { lib.createFolder(d.value.trim(), folder.value); ui.toast('Folder created') }
  if (d.type === 'rename' && d.value.trim()) { try { await lib.saveEdit(d.item.id, { name: d.value.trim() }) } catch (err) { ui.toast('Rename failed: ' + err.message, 'error') } }
  if (d.type === 'move') { lib.move(d.item.id, d.value); ui.toast('Moved') }
  dialog.value = null
}
async function emptyTrash() { if (confirm('Delete everything in Trash forever?')) { await lib.emptyTrash(); ui.toast('Trash emptied') } }

// ---- storage ----
const quota = ref(0)
onMounted(async () => { try { const e = await navigator.storage?.estimate?.(); quota.value = e?.quota || 0 } catch {} })
const colors = { image: '#8f6cf0', document: '#3b82f6', spreadsheet: '#22c55e', presentation: '#f59e0b', pdf: '#ef4444', note: '#ec4899', file: '#94a3b8' }
const usage = computed(() => Object.keys(colors).map(k => ({ k, c: colors[k], size: lib.items.filter(i => i.kind === k).reduce((n, i) => n + (i.size || 0), 0) })).filter(s => s.size))

// ---- ⋯ menu for one item ----
const openMenu = ref(null)
// line icons (same style as the sidebar menus)
const ICONS = {
  open: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z|M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  rename: 'M12 20h9|M16.38 3.62a1 1 0 0 1 3 3L7.37 18.63a2 2 0 0 1-.86.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.86z',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  folder: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
  download: 'M12 15V3|m7 10 5 5 5-5|M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4',
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  trash: 'M3 6h18|M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6|M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  restore: 'M3 12a9 9 0 1 0 3-6.7L3 8|M3 3v5h5'
}
const svg = (k) => h('svg', { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ICONS[k].split('|').map(d => h('path', { d })))
const menuPos = ref({})
const ItemMenu = defineComponent({
  props: { item: Object },
  setup(props) {
    const btn = (label, ico, fn, cls = '') => h('button', { class: cls, onClick: (e) => { e.stopPropagation(); openMenu.value = null; fn() } }, [svg(ico), label])
    const toggle = (e, i) => {
      if (openMenu.value === i.id) return (openMenu.value = null)
      const r = e.currentTarget.getBoundingClientRect(), hgt = 300
      menuPos.value = { left: Math.max(8, Math.min(r.right - 230, innerWidth - 240)) + 'px', top: (r.bottom + hgt > innerHeight ? Math.max(8, r.top - hgt - 6) : r.bottom + 6) + 'px' }
      openMenu.value = i.id
    }
    return () => {
      const i = props.item, isOpen = openMenu.value === i.id
      const items = view.value === 'trash'
        ? [btn('Restore', 'restore', () => { lib.restore(i.id); ui.toast('Restored') }), btn('Delete forever', 'trash', async () => { if (confirm(`Delete “${i.name}” forever?`)) { await lib.destroy(i.id); ui.toast('Deleted') } }, 'red')]
        : [btn(i.kind === 'folder' ? 'Open' : i.content != null ? 'Edit' : 'Open', 'open', () => open(i)),
           btn('Rename', 'rename', () => ask('rename', i)),
           btn(i.favorite ? 'Remove from favorites' : 'Add to favorites', 'star', () => lib.toggleFav(i.id)),
           btn('Move to folder', 'folder', () => ask('move', i)),
           ...(i.kind !== 'folder' ? [btn('Download', 'download', () => lib.download(i))] : []),
           ...(i.chatId ? [btn('Open chat', 'chat', () => router.push('/chat/' + i.chatId))] : []),
           h('div', { class: 'isep' }),
           btn('Delete', 'trash', async () => { if (!confirm(`Delete “${i.name}”?`)) return; try { await lib.deleteItem(i.id) } catch (e) { ui.toast('Delete failed: ' + e.message, 'error') } }, 'red')]
      return h('div', { class: 'im', onClick: (e) => e.stopPropagation() }, [
        h('button', { class: ['dots', { on: isOpen }], title: 'More', onClick: (e) => toggle(e, i) }, '⋯'),
        isOpen ? h(Teleport, { to: 'body' }, h('div', { class: 'imenu-pop', style: menuPos.value, onClick: (e) => e.stopPropagation() }, items)) : null
      ])
    }
  }
})
onMounted(() => document.addEventListener('click', () => (openMenu.value = null)))
// Esc closes any open popup / menu
const onEsc = (e) => { if (e.key !== 'Escape') return; menu.value = null; openMenu.value = null; editor.value = null; preview.value = null; dialog.value = null; storage.value = false }
onMounted(() => addEventListener('keydown', onEsc)); onUnmounted(() => removeEventListener('keydown', onEsc))
</script>

<style scoped>
.lib{position:relative;min-height:100%}
.head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:18px}
.head .page-title{margin:0}
.ttl{display:flex;align-items:center;gap:12px}
.trash-back{display:flex;align-items:center;gap:6px;height:38px;padding:0 14px;border-radius:20px;font-size:15px;font-weight:600;color:#444;background:#e8e8e8;box-shadow:3px 3px 8px #cbcbce,-3px -3px 8px #fff;transition:.2s}
 .trash-back:hover{color:#7c5ce0}
.fi{overflow:hidden}.fi img,.fi canvas{width:100%;height:100%;object-fit:cover}
.tools{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dd{position:relative}
.tb{position:relative;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;color:#333;transition:.2s}
.tb:hover{background:#dcdce0}.tb.on{background:#d2d2d7;color:#111}
.tb .badge{position:absolute;top:4px;right:4px;min-width:16px;height:16px;border-radius:8px;background:#8f6cf0;color:#fff;font-size:10px;display:grid;place-items:center}
/* tooltip like the screenshots */
[data-tip]:hover::after{content:attr(data-tip);position:absolute;top:calc(100% + 8px);left:50%;transform:translateX(-50%);background:#111;color:#fff;font-size:13px;font-weight:600;padding:6px 12px;border-radius:9px;white-space:nowrap;z-index:50;pointer-events:none}
.search{display:flex;align-items:center;gap:8px;height:44px;width:min(320px,70vw);padding:0 14px;border-radius:24px;background:#e8e8e8;color:#888;box-shadow:inset 3px 3px 7px #cbcbce,inset -3px -3px 7px #fff}
.search input{flex:1;border:none;outline:none;background:none;font-size:15px;min-width:0}
.search .x{color:#999;font-size:12px}
.newb{display:flex;align-items:center;gap:6px;height:44px;padding:0 18px;border-radius:24px;background:#111;color:#fff;font-weight:600;font-size:15px}
.newb:hover{background:#2a2830}
.pop{position:absolute;top:calc(100% + 8px);z-index:40;min-width:240px;padding:8px;border-radius:18px;background:#f4f4f5;box-shadow:0 20px 50px -14px rgba(40,30,80,.35),0 0 0 1px rgba(0,0,0,.05)}
.pop.left{left:0}.pop.right{right:0}
.pop .ph{font-size:13px;color:#999;padding:8px 12px 6px}
.pop button{display:flex;align-items:center;gap:12px;width:100%;padding:10px 12px;border-radius:10px;font-size:15px;text-align:left;color:#222}
.pop button:hover{background:#e6e4ec}
.pop button span{width:22px;text-align:center}
.pop button small{margin-left:auto;color:#999;font-size:12px}
.pop button em{margin-left:auto;color:#8f6cf0;font-style:normal;font-weight:700}
.pop button.sel{color:#6d4fd6}.pop .clr{color:#8f6cf0;font-weight:600;justify-content:center}
.pop .red{color:#d23445}
.pop .sep{height:1px;background:#dedce4;margin:6px 8px}
.drop-enter-active,.drop-leave-active{transition:.18s}.drop-enter-from,.drop-leave-to{opacity:0;transform:translateY(-6px)}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
.tabs button{padding:9px 18px;border-radius:22px;font-size:15px;font-weight:500;color:#444;transition:.2s}
.tabs button:hover{background:#dcdce0}.tabs button.on{background:#d2d2d7;color:#111}
.trashbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:18px;color:#777;font-size:14px}
.danger{padding:8px 16px;border-radius:20px;background:rgba(224,56,75,.12);color:#c62f3d;font-weight:600}
.crumbs{display:flex;align-items:center;gap:8px;margin:-6px 0 14px;font-size:14px;color:#888}
.crumbs a{cursor:pointer;color:#555}.crumbs a:last-child{color:#111;font-weight:600}.crumbs a:hover{color:#7c5ce0}
/* list */
.table{display:flex;flex-direction:column}
.tr{display:grid;grid-template-columns:1fr 140px 110px 44px;align-items:center;gap:10px;padding:10px 10px;border-bottom:1px solid #dcdce0;border-radius:10px;transition:background .15s;cursor:default}
.tr:not(.th):hover{background:#dfdfe3}
.th{color:#777;font-size:14px;border-radius:0;padding-bottom:12px}
.nm{display:flex;align-items:center;gap:14px;min-width:0;cursor:pointer}
.nm b{font-weight:500;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fi{width:40px;height:40px;border-radius:11px;display:grid;place-items:center;font-style:normal;font-size:19px;flex-shrink:0;background:#e8e8e8;box-shadow:3px 3px 7px #cbcbce,-3px -3px 7px #fff}
.muted{color:#888;font-size:14px}
.star{color:#f5b301;font-style:normal;font-size:14px}
.act{justify-self:end}
/* grid */
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:16px}
.gi{overflow:visible;cursor:pointer;transition:.2s;display:flex;flex-direction:column}
.gi:hover{transform:translateY(-3px)}
.thumb{position:relative;height:130px;border-radius:14px 14px 0 0;background:#e1e1e5;display:grid;place-items:center;overflow:hidden}
.thumb img,.thumb canvas{width:100%;height:100%;object-fit:cover}
.thumb pre{align-self:start;justify-self:start;margin:12px;font:12px/1.5 Inter,sans-serif;color:#666;white-space:pre-wrap;overflow:hidden;max-height:106px}
.thumb .big{font-size:44px}.thumb .star{position:absolute;top:8px;right:10px}
.gm{display:flex;align-items:center;gap:6px;padding:10px 8px 10px 12px}
.gt{flex:1;min-width:0}.gt b{display:block;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gt small{color:#888;font-size:12px}
/* ⋯ menu */
:deep(.im){position:relative}
:deep(.dots){width:34px;height:34px;border-radius:9px;font-size:20px;color:#666;line-height:1}
:deep(.dots:hover){background:#d2d2d7;color:#111}
:deep(.imenu){min-width:220px}
:deep(.imenu button){display:flex;align-items:center;gap:12px;width:100%;padding:9px 12px;border-radius:10px;font-size:14.5px;text-align:left;color:#222}
:deep(.imenu button:hover){background:#e6e4ec}:deep(.imenu button span){width:22px;text-align:center}:deep(.imenu .red){color:#d23445}
.empty{text-align:center;padding:56px 20px;color:var(--muted)}.empty>div{font-size:44px;margin-bottom:8px}.empty h3{color:var(--text);margin-bottom:6px}.empty p{max-width:420px;margin:auto}
.dropzone{position:fixed;inset:0;z-index:300;background:rgba(143,108,240,.15);backdrop-filter:blur(3px);display:grid;place-items:center;pointer-events:none}
.dropzone div{display:flex;flex-direction:column;align-items:center;gap:6px;padding:34px 48px;border-radius:24px;border:3px dashed #8f6cf0;background:#f4f4f5;font-size:40px}
.dropzone b{font-size:18px}.dropzone small{font-size:14px;color:#777}
/* dialogs */
.ed{max-width:720px;width:100%;display:flex;flex-direction:column;gap:10px}.ed.wide{max-width:900px}
.mtop .title{flex:1}.title{border:none;outline:none;background:none;font-size:22px;font-weight:700;padding:4px 2px}
.body{min-height:300px;border:none;outline:none;resize:vertical;background:#e8e8e8;border-radius:14px;padding:14px;font:15px/1.6 Inter,sans-serif;box-shadow:inset 3px 3px 7px #c9c9cd,inset -3px -3px 7px #f6f6f8}
.sheet{overflow:auto;max-height:55vh;border-radius:12px;background:#fff}
.sheet table{border-collapse:collapse;font-size:14px}
.sheet th{background:#ececf0;color:#777;font-weight:600;padding:6px 10px;border:1px solid #ddd;min-width:34px}
.sheet td{border:1px solid #ddd;padding:0}.sheet input{width:120px;border:none;outline:none;padding:7px 8px;font-size:14px;background:none}
.sheet input:focus{background:#f3eeff}
.sb{display:flex;gap:8px;padding:8px}.sb button{padding:6px 12px;border-radius:8px;background:#ececf0;font-size:13px}
.ef{display:flex;align-items:center;gap:10px}.ef small{flex:1;color:#888}
.pv{max-width:900px;width:100%}
.pvh{display:flex;align-items:center;gap:6px;margin-bottom:12px}.pvh b{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pv img,.pv canvas{display:block;max-width:100%;max-height:70vh;margin:auto;border-radius:12px}
.pv iframe{width:100%;height:70vh;border:none;border-radius:12px;background:#fff}
.nopv{text-align:center;padding:40px 10px}.nopv span{font-size:54px}.nopv p{color:#777;margin:8px 0 16px}
.small{max-width:420px}.small h3{margin-bottom:14px}
.folders{display:flex;flex-direction:column;gap:4px;max-height:300px;overflow:auto}
.folders button{text-align:left;padding:10px 12px;border-radius:10px;font-size:15px}.folders button:hover{background:#dedde3}.folders button.sel{background:#d8cff7;color:#5b3fc4}
.df{display:flex;justify-content:flex-end;gap:10px;margin-top:18px}
.used{margin:14px 0 8px}.used b{font-size:24px}
.bar{display:flex;height:12px;border-radius:8px;overflow:hidden;background:#d9d9de}.bar i{display:block;height:100%}
.legend{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:12px;font-size:13px;color:#666}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}
.li-enter-active,.li-leave-active,.gr-enter-active,.gr-leave-active{transition:.25s}.li-enter-from,.li-leave-to,.gr-enter-from,.gr-leave-to{opacity:0;transform:translateY(6px)}
@media(max-width:700px){
  .head{flex-direction:column;align-items:stretch}.tools{gap:6px}.search{flex:1;width:auto;order:5;min-width:100%}
  .tr{grid-template-columns:1fr 44px}.hide-sm{display:none}
  .grid{grid-template-columns:repeat(2,1fr);gap:10px}.thumb{height:100px}
  .pop{min-width:220px}.tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin-right:-18px;padding-right:18px}.tabs::-webkit-scrollbar{display:none}.tabs button{padding:7px 13px;font-size:14px;white-space:nowrap;flex-shrink:0}
  .ed .body{min-height:220px}
}
.pager{display:flex;align-items:center;justify-content:center;gap:8px;margin:22px 0 8px;flex-wrap:wrap}
.pager button{min-width:38px;height:36px;padding:0 12px;border-radius:10px;background:#e8e8e8;box-shadow:3px 3px 7px #cbcbce,-3px -3px 7px #fff;font-weight:600;font-size:14px;color:#4b4658}
.pager button.on{background:#8b5cf6;color:#fff;box-shadow:none}.pager button:disabled{opacity:.45;cursor:default}.pager button.dots{box-shadow:none;background:none}
.pager small{color:#8a8794;margin-left:6px}
/* ---- ChatGPT-style grid ---- */
.grid{grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:20px}
.gi{position:relative;height:330px;border-radius:22px;overflow:hidden;padding:0;background:#efeff1;box-shadow:6px 6px 16px #cbcbce,-6px -6px 16px #fafafa}
.gi:hover{transform:translateY(-4px);box-shadow:10px 12px 26px #c3c3c8,-6px -6px 16px #fafafa}
.gi .thumb{flex:1;height:auto;border-radius:0;background:#f6f6f8}
.gi.k-image .thumb{position:absolute;inset:0;background:#fff}
.gi .thumb .big{font-size:64px;display:flex;flex-direction:column;align-items:center;gap:6px}.gi .thumb .big small{font-size:15px;font-weight:700;color:#e5484d}
.gi.k-folder .thumb .big small{color:#8a8794;font-weight:500}
.gi .thumb pre{max-height:none;height:calc(100% - 24px);margin:14px 16px;font-size:13px;color:#55525e}
.ghead{display:flex;align-items:center;gap:10px;padding:16px 18px;border-bottom:1px solid #dddce2;font-size:15px}
.ghead b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}.gico{font-size:18px}
.gi .gm{position:absolute;left:0;right:0;bottom:0;padding:34px 10px 12px 16px;background:linear-gradient(transparent,rgba(20,16,30,.62));color:#fff;opacity:0;transition:opacity .2s}
.gi:hover .gm,.gi:focus-within .gm{opacity:1}
.gi .gt small{color:rgba(255,255,255,.8)}
.gi:not(.k-image) .gm{background:linear-gradient(transparent,rgba(239,239,241,.96) 40%);color:#1d1b22}.gi:not(.k-image) .gt small{color:#77737f}
.gi:not(.k-image) .gt b{display:none}
@media (hover:none){.gi .gm{opacity:1}}
@media(max-width:640px){.grid{grid-template-columns:repeat(2,1fr);gap:12px}.gi{height:230px}}
/* ---- ChatGPT-like header spacing ---- */
.head{align-items:center;margin-bottom:26px}
.tools{gap:14px}
.tools .tb{width:42px;height:42px;border-radius:50%}
.tools .tb + .tb{margin-left:-10px}
.tools .tb:nth-last-of-type(1){margin-right:0}
.tools > .tb:last-of-type{margin-right:20px}
.tools .search{width:300px;height:44px;margin-right:8px}
.tools .newb{height:44px;padding:0 20px;border-radius:999px}
.tabs{gap:10px;margin-bottom:28px}
.tabs button{padding:10px 20px;border-radius:999px;font-size:15px}
@media(max-width:900px){.tools .search{width:200px}.tools > .tb:last-of-type{margin-right:6px}}
.sync{font-style:normal;font-size:13px;margin-left:6px;position:relative}
.sync[data-tip]:hover::after{content:attr(data-tip);position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);background:#2b2833;color:#fff;font-size:12px;padding:5px 9px;border-radius:8px;white-space:nowrap;z-index:30}
</style>
<style>
/* Library item menu (teleported to <body>, so not scoped) */
.imenu-pop{position:fixed;z-index:700;width:230px;padding:7px;border-radius:16px;background:#ececef;box-shadow:0 22px 50px -14px rgba(40,25,80,.4),0 0 0 1px rgba(0,0,0,.05);animation:impop .14s ease-out}
@keyframes impop{from{opacity:0;transform:scale(.96)}}
.imenu-pop button{display:flex;align-items:center;gap:13px;width:100%;padding:10px 12px;border-radius:10px;font-size:14.5px;color:#1d1b22;text-align:left;background:none;border:0;cursor:pointer;font-family:inherit}
.imenu-pop button:hover{background:#dcd7ea}
.imenu-pop svg{flex-shrink:0;color:#4b4658}
.imenu-pop .red,.imenu-pop .red svg{color:#e5484d}.imenu-pop .red:hover{background:#f6dcdd}
.imenu-pop .isep{height:1px;background:#d6d4dd;margin:5px 6px}
.nofile{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:60vh;font-size:44px;color:#8a8794}.nofile b{font-size:16px;color:#3d3a46}.nofile small{font-size:13px}
</style>
