<template>
  <div ref="root" class="composer" :class="{ compact }" v-click-out="closeAll">
    <div class="inner">
      <div v-if="cs.files.length" class="pending">
        <div v-for="(f, i) in cs.files" :key="i" class="fchip"><CanvasImg v-if="f.type?.startsWith('image')" :src="f.url" /><span v-else>{{ f.reading ? '⏳' : '📄' }} {{ f.name }}<small v-if="f.reading" class="rd"> · reading…</small><small v-else-if="f.text" class="rd"> · {{ f.text.length.toLocaleString() }} characters read</small></span><button @click="cs.files.splice(i, 1)">✕</button></div>
      </div>
      <textarea ref="ta" v-model="cs.text" :rows="compact ? 1 : 2" :placeholder="cs.image ? 'Describe the image you want...' : 'Ask me anything...'" @input="grow" @keydown.enter.exact.prevent="submit"></textarea>
      <small v-if="cs.text.length > 3500" class="lim" :class="{ over: cs.text.length > 4000 }">{{ cs.text.length }} / 4000</small>
      <div v-if="activeModes.length" class="modes">
        <transition-group name="chip">
          <span v-for="m in activeModes" :key="m.k" class="mode"><Icon :name="m.i" :size="14"/>{{ m.l }}<button @click="cs[m.k] = false">✕</button></span>
        </transition-group>
      </div>
      <div class="bar">
        <div class="lt">
          <div class="plusw">
            <button class="ic plus" :class="{ on: menu }" :title="menu ? 'Close' : 'Add'" @click.stop="toggleMenu"><Icon name="plus" :size="20"/></button>
            <transition name="menu">
              <!-- ChatGPT-style + menu: compact, opens right next to the + button -->
              <div v-if="menu" class="pmenu" :class="{ up: openUp }">
                <button @click="pickFile"><span class="mi">📎</span><b>Add photos & files</b></button>
                <button @click="showLib = true; menu = false; lib.load()"><span class="mi">🗂️</span><b>Add from library</b></button>
                <div class="sep"></div>
                <button @click="toggle('image')"><span class="mi">🖼️</span><b>Create image</b><em v-if="cs.image">✓</em></button>
                <button @click="toggle('think')"><span class="mi">🧠</span><b>Thinking</b><em v-if="cs.think">✓</em></button>
                <button @click="toggle('deep')"><span class="mi">🔭</span><b>Deep research</b><em v-if="cs.deep">✓</em></button>
                <button @click="toggle('web')"><span class="mi">🌐</span><b>Web search</b><em v-if="cs.web">✓</em></button>
                <div class="sep"></div>
                <div class="more" @mouseenter="sub = 'more'" @mouseleave="sub = null">
                  <button @click.stop="sub = sub === 'more' ? null : 'more'"><span class="mi">➕</span><b>More</b><em class="arr">›</em></button>
                  <transition name="menu"><div v-if="sub === 'more' || sub === 'p'" class="pmenu side">
                    <button @click.stop="chat.ensureProjects(); sub = sub === 'p' ? null : 'p'"><span class="mi">📁</span><b>Work in a project</b><em class="arr">›</em></button>
                    <div v-if="sub === 'p'" class="subl">
                      <button v-for="p in chat.projects" :key="p.id" @click="toProject(p)"><span class="pd" :style="{ background: p.color }"></span>{{ p.name }}</button>
                      <button @click="$router.push({ path: '/projects', query: { new: 1 } }); menu = false"><span class="pd plusd">＋</span>New project</button>
                    </div>
                    <button @click="showSketch = true; menu = false"><span class="mi">✏️</span><b>Sketch</b></button>
                  </div></transition>
                </div>
              </div>
            </transition>
          </div>
          <button class="deep" :class="{ on: cs.deep }" @click="cs.deep = !cs.deep"><Icon name="atom" :size="17"/><span>Deeper Research</span></button>
          <label class="ic" title="Upload image"><Icon name="images" :size="19"/><input type="file" accept="image/*" multiple hidden @change="attach" /></label>
          <button class="ic" :class="{ on: cs.prompts }" title="Saved prompts" @click.stop="togglePrompts"><Icon name="bulb" :size="19"/></button>
        </div>
        <div class="rt">
          <button class="ic" title="Choose model" @click.stop="$emit('models')"><Icon name="cpu" :size="19"/></button>
          <button class="ic" :class="{ on: cs.web }" title="Web search" @click="cs.web = !cs.web"><Icon name="globe" :size="19"/></button>
          <button v-if="chat.busy" class="go stop" title="Stop" @click="chat.stop(); ta?.focus()"><span class="sq"></span></button>
          <button v-else-if="cs.text.trim() || cs.files.length" class="go" :disabled="chat.busy" title="Send" @click="submit"><Icon name="send" :size="20"/></button>
          <button v-else class="go" :class="{ live: cs.listening }" title="Voice" @click="mic"><Icon name="mic" :size="20"/></button>
        </div>
      </div>
    </div>
    <div class="foot">
      <button class="sp" @click.stop="togglePrompts"><Icon name="sparkle" :size="18"/>Saved prompts</button>
      <label class="af"><Icon name="clip" :size="16"/>Attach file<input type="file" multiple hidden @change="attach" /></label>
    </div>
    <div v-if="cs.prompts" class="prompts" :class="{ up: openUp }">
      <div class="mh"><span>Saved prompts</span><button class="xbtn" title="Close" @click.stop="cs.prompts = false">✕</button></div>
      <button v-for="p in savedPrompts" :key="p" @click="cs.text = p; cs.prompts = false">{{ p.length > 120 ? p.slice(0, 120) + '…' : p }}</button>
      <p v-if="!savedPrompts.length" class="noprompt">Your previous questions will show up here.</p>
    </div>
    <input ref="fileIn" type="file" multiple hidden @change="attach" />

    <!-- Library picker (Teleport: rendered on <body> so it is never cut off inside the chat bar) -->
    <Teleport to="body">
    <div v-if="showLib" class="modal-bg nyx-modal" @click.self="showLib = false">
      <div class="card modal lib">
        <div class="mtop"><h3>Add from library</h3><button class="xbtn" title="Close" @click="showLib = false">✕</button></div>
        <input v-model="lq" class="input" placeholder="Search your files..." />
        <div class="lgrid">
          <button v-for="i in libItems" :key="i.id" @click="addLib(i)">
            <CanvasImg v-if="i.kind === 'image' && libThumbs[i.id]" :src="libThumbs[i.id]" /><span v-else class="lf">{{ KINDS[i.kind]?.i || '📎' }}</span>
            <small>{{ i.name }}</small>
          </button>
        </div>
        <p v-if="!libItems.length" class="none">Your library is empty.</p>
      </div>
    </div>
    </Teleport>

    <!-- Sketch (Teleport to <body>: full screen, not inside the chat bar) -->
    <Teleport to="body">
    <div v-if="showSketch" class="modal-bg nyx-modal" @click.self="showSketch = false">
      <div class="card modal sk">
        <div class="skh"><h3>Sketch</h3>
          <div class="sw"><button v-for="c in ['#1d1b22','#8f6cf0','#e0384b','#22a06b','#2f80ed']" :key="c" :style="{ background: c }" :class="{ on: pen === c && !eraser }" @click="pen = c; eraser = false"></button>
            <button class="tool" :class="{ on: eraser }" title="Eraser" @click="eraser = !eraser">⌫</button>
            <select v-model.number="size" class="tool" title="Brush size"><option :value="2">Thin</option><option :value="4">Medium</option><option :value="9">Thick</option></select>
            <button class="tool" title="Undo" :disabled="!undoStack.length" @click="undo">↶</button>
          </div>
          <button class="xbtn" title="Close" @click="showSketch = false">✕</button>
        </div>
        <canvas ref="cv" width="560" height="340" @pointerdown="down" @pointermove="move" @pointerup="drawing = false" @pointerleave="drawing = false"></canvas>
        <div class="skf"><button class="btn btn-ghost" @click="clearCv">Clear</button><button class="btn btn-ghost" @click="showSketch = false">Cancel</button><button class="btn btn-primary" @click="attachSketch">Attach sketch</button></div>
      </div>
    </div>
    </Teleport>
  </div>
</template>
<script setup>
import { secureOnly } from '../lib/copy'
import CanvasImg from './CanvasImg.vue'
import { reactive, ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import Icon from './Icon.vue'
import { cs } from '../store/composer'
import { useLibrary, KINDS } from '../store/library'
import { canExtract, extractText } from '../lib/extract'
import { useChat } from '../store/chat'
import { useUi } from '../store/ui'
const props = defineProps({ compact: Boolean })
const emit = defineEmits(['send', 'models'])
const chat = useChat(), ui = useUi()
const ta = ref(null), fileIn = ref(null), menu = ref(false), sub = ref(null), showLib = ref(false), lq = ref(''), showSketch = ref(false)
const cv = ref(null), pen = ref('#1d1b22'), drawing = ref(false), eraser = ref(false), size = ref(4), undoStack = ref([])
// "Saved prompts" = the questions you asked before (from your chats' messages, GET /v1/chat/{id}/message)
const savedPrompts = computed(() => {
  const seen = new Set(), out = []
  for (const c of chat.listed) for (const m of [...(c.messages || [])].reverse()) {
    const t = (m.content || '').replace(/^(\[[^\]]+\]\s*)+/, '').trim()
    if (m.role === 'user' && t && t !== 'Continue' && !m.failed && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t) }
    if (out.length >= 8) return out
  }
  // chats not opened yet: use their titles (they come from the first message)
  for (const c of chat.listed) { const t = c.title; if (t && t !== 'New chat' && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t) } if (out.length >= 8) break }
  return out
})
const modeDefs = [{ k: 'image', l: 'Create image', i: 'images' }, { k: 'web', l: 'Web search', i: 'globe' }, { k: 'deep', l: 'Deep research', i: 'atom' }, { k: 'think', l: 'Thinking', i: 'bulb' }]
const activeModes = computed(() => modeDefs.filter(m => cs[m.k]))
// "Add from library": any file / note in your Library (not folders)
const lib = useLibrary()
const libItems = computed(() => lib.live.filter(i => i.kind !== 'folder' && i.name.toLowerCase().includes(lq.value.toLowerCase())))
const libThumbs = reactive({})
watch([showLib, () => libItems.value.length], async () => { if (showLib.value) for (const i of libItems.value) if (i.kind === 'image' && !libThumbs[i.id]) libThumbs[i.id] = await lib.blobFor(i) })
const vClickOut = { mounted(el, b) { el._h = e => !el.contains(e.target) && b.value(); document.addEventListener('click', el._h) }, unmounted(el) { document.removeEventListener('click', el._h) } }
// open the + menu / saved prompts ABOVE the chat bar when there is not enough room below it
const root = ref(null), openUp = ref(false)
// opens DOWNWARD (like ChatGPT). Only the chat bar at the bottom of a conversation (compact) opens upward.
// On the home screen the page scrolls so the whole menu is visible.
function decideDirection() {
  openUp.value = props.compact
  if (!openUp.value) nextTick(() => setTimeout(() => root.value?.querySelector('.pmenu, .prompts')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60))
}
function toggleMenu() { decideDirection(); menu.value = !menu.value; sub.value = null; cs.prompts = false }
function togglePrompts() { decideDirection(); cs.prompts = !cs.prompts; menu.value = false }
// Esc closes whatever is open (menu, prompts, sketch, library)
const onEsc = (e) => { if (e.key === 'Escape') { menu.value = false; cs.prompts = false; showSketch.value = false; showLib.value = false } }
onMounted(() => addEventListener('keydown', onEsc)); onUnmounted(() => removeEventListener('keydown', onEsc))
function closeAll() { menu.value = false; cs.prompts = false }
function grow() { const e = ta.value; if (!e) return; e.style.height = 'auto'; e.style.height = Math.min(e.scrollHeight, 200) + 'px' }
function submit() { if (chat.busy) return; if (cs.files.some(f => f.reading)) return ui.toast('Still reading the file… one moment'); emit('send'); nextTick(() => ta.value && (ta.value.style.height = 'auto')) }
function toggle(k) { cs[k] = !cs[k]; menu.value = false; ta.value?.focus() }
function pickFile() { menu.value = false; fileIn.value.click() }
// Word / PowerPoint / Excel / PDF: their text is read here so the AI gets the file's content
function attach(e) {
  for (const f of e.target.files) {
    const r = new FileReader()
    r.onload = async () => {
      cs.files.push({ name: f.name, type: f.type, url: r.result, reading: canExtract(f.name, f.type) })
      const item = cs.files[cs.files.length - 1]
      if (item.reading) { item.text = await extractText(f.name, f.type, f); item.reading = false; if (!item.text) ui.toast(`Could not read the text of ${f.name}`, 'error') }
    }
    r.readAsDataURL(f)
  }
  e.target.value = ''
}
async function addLib(i) {
  showLib.value = false
  // notes / documents: put their text in the message; files / images: attach them
  if (i.content != null) { cs.text += (cs.text ? '\n\n' : '') + i.content; return }
  const url = await lib.dataUrl(i)
  if (!url) return ui.toast('This file is no longer stored in this browser', 'error')
  cs.files.push({ name: i.name, type: i.mime || (i.kind === 'image' ? 'image/png' : 'file'), url, fromLibrary: i.id, libId: i.id })
}
function toProject(p) {
  if (chat.active) chat.moveToProject(chat.active.id, p.id)
  else chat.pendingProject = p.id
  ui.toast('Working in ' + p.name); menu.value = false
}
function mic() {
  if (!window.isSecureContext) return ui.toast(secureOnly('The microphone'), 'error')
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SR) return ui.toast('Voice input is not supported in this browser', 'error')
  const r = new SR(); r.lang = 'en-US'; cs.listening = true
  r.onresult = e => (cs.text += (cs.text ? ' ' : '') + e.results[0][0].transcript)
  r.onend = () => (cs.listening = false); r.start()
}
watch(showSketch, async v => { if (v) { await nextTick(); clearCv() } })
function ctx() { return cv.value.getContext('2d') }
function clearCv(keepUndo) { const c = ctx(); c.fillStyle = '#fff'; c.fillRect(0, 0, 560, 340); if (keepUndo !== true) undoStack.value = [] }
function pos(e) { const r = cv.value.getBoundingClientRect(); return [(e.clientX - r.left) * 560 / r.width, (e.clientY - r.top) * 340 / r.height] }
function down(e) { drawing.value = true; undoStack.value.push(cv.value.toDataURL()); if (undoStack.value.length > 30) undoStack.value.shift(); const c = ctx(); c.beginPath(); c.moveTo(...pos(e)) }
function undo() { const u = undoStack.value.pop(); if (!u) return; const img = new Image(); img.onload = () => { clearCv(true); ctx().drawImage(img, 0, 0) }; img.src = u }
function move(e) { if (!drawing.value) return; const c = ctx(); c.strokeStyle = eraser.value ? '#fff' : pen.value; c.lineWidth = eraser.value ? size.value * 4 : size.value; c.lineCap = 'round'; c.lineTo(...pos(e)); c.stroke() }
function attachSketch() { cs.files.push({ name: 'sketch.png', type: 'image/png', url: cv.value.toDataURL() }); showSketch.value = false; ui.toast('Sketch attached') }
</script>
<style scoped>
.composer{position:relative;z-index:30;text-align:left;background:#e8e8e8;border-radius:22px;padding:6px;animation:fadeUp .7s .28s both;transition:.3s;box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff}
@keyframes fadeUp{from{opacity:0;transform:translateY(18px)}}
.composer:focus-within{box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff,0 0 0 3px rgba(143,108,240,.18)}
.inner{background:#e8e8e8;border-radius:17px;padding:16px 16px 12px;box-shadow:inset 4px 4px 9px #cdcdcd,inset -4px -4px 9px #fff}
textarea{width:100%;border:none;outline:none;resize:none;font-size:15.5px;line-height:1.5;background:none;min-height:52px;max-height:200px;color:#222;font-family:inherit}
.compact textarea{min-height:26px}
textarea::placeholder{color:#9d9aa6}
.modes{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.mode{display:inline-flex;align-items:center;gap:6px;padding:5px 8px 5px 10px;border-radius:20px;background:#efe6ff;color:#7c5ce0;font-size:13px;font-weight:500}
.mode button{font-size:10px;width:16px;height:16px;border-radius:50%;opacity:.7}.mode button:hover{background:#dccbff;opacity:1}
.chip-enter-active,.chip-leave-active{transition:.25s}.chip-enter-from,.chip-leave-to{opacity:0;transform:scale(.7)}
.bar{display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px}
.lt,.rt{display:flex;align-items:center;gap:6px}
.lt{border-radius:12px;padding:3px}
.plusw{position:relative}
.plus{border-radius:50%!important;box-shadow:4px 4px 8px #c9c9c9,-4px -4px 8px #fff;transition:.3s!important}
.plus.on{transform:rotate(45deg);color:#8f6cf0!important;box-shadow:inset 3px 3px 6px #c9c9c9,inset -3px -3px 6px #fff}
.pmenu{position:absolute;left:0;top:calc(100% + 8px);width:250px;background:#e8e8e8;border-radius:18px;padding:6px;z-index:40;box-shadow:8px 8px 18px rgba(0,0,0,.16),-6px -6px 14px rgba(255,255,255,.85),0 0 0 1px rgba(124,92,255,.14)}
.pmenu button:hover{background:rgba(139,92,246,.12)!important;color:#6d3fe0}
.pmenu b{font-weight:500}
.pmenu.side{left:calc(100% + 6px);top:-6px;bottom:auto;width:240px}
.pmenu.up .pmenu.side{top:auto;bottom:-6px}
.more{position:relative}
.pmenu .sep{height:1px;background:#d6d3dd;margin:4px 6px}
.pmenu svg{color:#555;flex-shrink:0}
.pmenu em.arr{margin-left:auto;color:#999;font-size:18px;line-height:1}
.pmenu.up{top:auto;bottom:calc(100% + 10px)}
.pmenu button,.subl button{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:8px 10px;border-radius:10px;font-size:14.5px;color:#1d1b22;transition:background .12s}
.pmenu button:hover,.subl button:hover{background:#ececf0}
.mi{width:22px;text-align:center;font-size:17px;flex-shrink:0}
.pmenu b{font-weight:500;white-space:nowrap}.pmenu small{color:#9b98a4;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
.pmenu em{font-style:normal;color:#8f6cf0;font-weight:700;margin-left:auto}.pmenu em.cn{color:#222;font-weight:500;font-size:13.5px}
.subl{margin:0 0 4px 34px;padding-left:8px;border-left:2px solid #dccbff}
.subl button{font-size:14px;padding:8px 10px}
.pd{width:10px;height:10px;border-radius:3px}.plusd{width:auto;height:auto;color:#8f6cf0;font-weight:700}
.sep{height:1px;background:#dedce4;margin:6px 8px}
.menu-enter-active,.menu-leave-active{transition:.22s cubic-bezier(.4,0,.2,1)}.menu-enter-from,.menu-leave-to{opacity:0;transform:translateY(-8px) scale(.97)}
.pmenu.up.menu-enter-from{transform:translateY(8px) scale(.97)}
.deep{display:flex;align-items:center;gap:8px;height:38px;padding:0 13px;border-radius:10px;border:1px solid #c9b2fb;background:#efe6ff;color:#8f6cf0;font-size:15px;font-weight:500;transition:.25s}
.deep:hover{background:#e6dbff}
.deep.on{background:linear-gradient(135deg,#b893ff,#8f6cf0);color:#fff;border-color:transparent;box-shadow:0 6px 16px -6px rgba(143,108,240,.7)}
.ic{width:36px;height:36px;border-radius:9px;display:grid;place-items:center;color:#444;cursor:pointer;transition:.2s}
.ic:hover{background:#dcdcdf;color:#000}.ic.on{background:#efe6ff;color:#8f6cf0}
.go{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 35% 30%,#d9c4ff,#8f6cf0 70%);box-shadow:4px 4px 10px #c3c3c3,-4px -4px 10px #fff,0 6px 16px -4px rgba(143,108,240,.6);transition:.25s}
.go:hover{transform:scale(1.07)}.go:disabled{opacity:.5}
.go.live{animation:ping 1s infinite}
@keyframes ping{0%{box-shadow:0 0 0 0 rgba(143,108,240,.6)}100%{box-shadow:0 0 0 16px rgba(143,108,240,0)}}
.foot{display:flex;justify-content:space-between;align-items:center;padding:10px 12px 6px 18px}
.compact .foot{display:none}
.sp{display:flex;align-items:center;gap:10px;font-size:15px;font-weight:500;color:#222}.sp svg{color:#8f6cf0}
.af{display:flex;align-items:center;gap:7px;height:34px;padding:0 11px;background:#e8e8e8;border-radius:9px;font-size:13.5px;cursor:pointer;transition:.2s;box-shadow:3px 3px 7px #cacaca,-3px -3px 7px #fff}
.af:hover{color:#8f6cf0}
.prompts{position:absolute;left:6px;right:6px;top:calc(100% + 8px);background:#f3f3f3;border-radius:14px;padding:6px;box-shadow:0 20px 40px -15px rgba(60,30,120,.3);z-index:20;animation:fadeUp .25s both}
.prompts.up{top:auto;bottom:calc(100% + 8px)}
.prompts button{display:block;width:100%;text-align:left;padding:10px 12px;border-radius:8px;font-size:14px}.prompts button:hover{background:#e4e1ec}
.pending{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px}
.fchip{position:relative;background:#f1f1f1;border-radius:10px;padding:6px 10px;font-size:13px;box-shadow:3px 3px 6px #cacaca,-3px -3px 6px #fff}
.fchip img,.fchip canvas{width:64px;height:64px;object-fit:cover;border-radius:6px;display:block}
.fchip button{position:absolute;top:-7px;right:-7px;width:20px;height:20px;border-radius:50%;background:#e0384b;color:#fff;font-size:10px}
.modal{background:#f3f3f3!important;border:none!important;text-align:left;cursor:default}
.lib{max-width:560px}.lib h3,.sk h3{margin-bottom:14px}
.lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;margin-top:14px;max-height:340px;overflow-y:auto}
.lgrid button{display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:12px;background:#e8e8e8;box-shadow:3px 3px 7px #cacaca,-3px -3px 7px #fff;text-align:left}
.lgrid button:hover{color:#8f6cf0}
.lgrid img,.lf{width:100%;height:80px;object-fit:cover;border-radius:8px;display:grid;place-items:center;font-size:30px;background:#ddd}
.lgrid small{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.none{color:#999;font-size:14px;margin-top:14px}
.sk{max-width:620px}.skh{display:flex;justify-content:space-between;align-items:center}
.sw{display:flex;gap:8px}.sw button{width:22px;height:22px;border-radius:50%;transition:.2s}.sw button.on{outline:2px solid #8f6cf0;outline-offset:2px}
canvas{width:100%;border-radius:12px;background:#fff;cursor:crosshair;touch-action:none;box-shadow:inset 0 0 0 1px #ddd}
.skf{display:flex;justify-content:flex-end;gap:10px;margin-top:14px}
@media(max-width:860px){.deep span{display:none}.pmenu.side{left:0;bottom:calc(100% + 6px)}}
@media(max-width:600px){
  .composer{border-radius:18px;padding:4px}.inner{padding:12px 12px 10px;border-radius:15px}
  textarea{font-size:16px;min-height:40px}   /* 16px stops iPhone zooming in */
  .deep{padding:0 10px;height:34px}.ic{width:32px;height:32px}.go{width:40px;height:40px}
  .lt>label.ic,.lt>button.ic:not(.plus){display:none}   /* image + saved prompts are still in the ＋ menu / footer */
  .foot{padding:8px 8px 4px 12px}.sp{font-size:14px}
  .pmenu{width:min(250px,80vw)}
}
.noprompt{padding:10px 12px;font-size:13.5px;color:#999}
.go.stop{background:#1d1b22;box-shadow:4px 4px 10px #c3c3c3,-4px -4px 10px #fff}.go.stop .sq{width:13px;height:13px;border-radius:3px;background:#fff}
.mh{display:flex;align-items:center;justify-content:space-between;padding:4px 6px 6px 12px;font-size:12.5px;font-weight:600;color:#999;text-transform:uppercase;letter-spacing:.4px}
.xbtn{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:14px;color:#666;transition:.2s;flex-shrink:0}
.xbtn:hover{background:#dedce4;color:#111}
.mtop{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.mtop h3{margin:0}
.skh{gap:10px;flex-wrap:wrap}.skh h3{margin:0}.skh .sw{flex:1;justify-content:flex-end;flex-wrap:wrap;align-items:center}
.tool{height:26px;min-width:26px;padding:0 6px;border-radius:8px;background:#ececf0;font-size:13px;border:none}.tool.on{background:#8f6cf0;color:#fff}.tool:disabled{opacity:.4}
.sk{width:min(640px,94vw)}
@media(max-width:600px){.sk .skf{flex-wrap:wrap}}
.pmenu,.pmenu.side{background:#e8e8e8!important;border:1px solid rgba(139,92,246,.18)}
.pmenu button{background:transparent!important}.pmenu button:hover{background:rgba(139,92,246,.13)!important;color:#6d3fe0}
.pmenu .sep{background:rgba(139,92,246,.18)!important}
.lim{position:absolute;right:18px;top:8px;font-size:12px;color:#8a8794;background:#e8e8e8;padding:2px 8px;border-radius:8px}.lim.over{color:#e5484d;font-weight:600}
.rd{color:#8a8794;font-size:11.5px}
</style>
