<template>
  <div class="chat">
    <header>
      <div class="hl-left">
      <!-- chat inside a project: show which one (click = back to the project) -->
      <router-link v-if="activeProject" :to="'/projects/' + activeProject.id" class="pcrumb" :title="'Project: ' + activeProject.name"><i :style="{ background: activeProject.color }"></i>{{ activeProject.name }}</router-link>
      <div class="msel" v-click-out="() => (showModels = false)">
        <button class="mbtn" @click="showModels = !showModels; chat.ensureModels()"><span class="mdot"></span>{{ currentModel?.name || 'Choose model' }}<Icon name="chevron" :size="16"/></button>
        <transition name="drop">
          <div v-if="showModels" class="mlist">
            <input v-model="mq" placeholder="Search models..." />
            <p v-if="!chat.models.length" class="nomod">No free models came from the server</p><div class="ms"><button v-for="m in models" :key="m.id" :class="{ on: m.id === modelId }" @click="pick(m.id)"><b>{{ m.name }}</b><small>{{ m.provider }} · Free</small></button></div>
          </div>
        </transition>
      </div>
      </div>
      <div class="hr">
        <!-- theme: Original / Dark -->
        <button v-if="!chat.active" class="hb plain thb" :title="theme === 'dark' ? 'Original theme' : 'Dark theme'" @click="toggleTheme">
          <span class="ti">{{ theme === 'dark' ? '☀️' : '🌙' }}</span><span class="tl">{{ theme === 'dark' ? 'Original' : 'Dark' }}</span>
        </button>
        <div class="msel" v-click-out="() => (more = false)">
          <button class="hb plain" @click="more = !more; chat.ensureProjects()"><Icon name="dots" :size="20"/></button>
          <transition name="drop"><div v-if="more" class="mlist small right">
            <button v-if="chat.active" @click="rename"><Icon name="edit" :size="15"/> Rename chat</button>
            <button v-if="chat.active" @click="duplicate"><Icon name="copy" :size="15"/> Duplicate chat</button>
            <button v-if="chat.active && !chat.active.locked" @click="lock"><Icon name="lock" :size="15"/> Lock chat</button>
            <div v-if="chat.active && chat.projects.length" class="sub">Move to project
              <button v-for="p in chat.projects" :key="p.id" @click="chat.moveToProject(chat.active.id, p.id); ui.toast('Moved to ' + p.name); more=false"><Icon name="folder" :size="15"/> {{ p.name }}</button>
            </div>
            <button @click="$router.push('/settings')"><Icon name="settings" :size="15"/> Settings</button>
            <button v-if="chat.active" class="red" @click="del"><Icon name="trash" :size="15"/> Delete chat</button>
          </div></transition>
        </div>
        <button class="hb sq" title="Copy link" @click="copyLink"><Icon name="link" :size="18"/></button>
      </div>
    </header>

    <div class="scroll" :class="{ homeMode: !messages.length }" ref="box">
      <div v-if="chat.active?.locked && !chat.unlocked[chat.active.id]" class="locked">
        <div class="lk"><Icon name="lock" :size="30"/></div>
        <h2>This chat is locked</h2><p>Enter your chat passcode to open it.</p>
        <form @submit.prevent="unlock"><input v-model="code" type="password" inputmode="numeric" maxlength="6" placeholder="••••" autofocus /><button class="go2" :disabled="unlocking || !code">{{ unlocking ? '…' : 'Unlock' }}</button></form>
        <p v-if="unlockErr" class="uerr">{{ unlockErr }}</p>
      </div>
      <div v-else-if="chat.loadingMsgs" class="locked"><span class="spinner dark"></span><p>Loading messages…</p></div>
      <div v-else-if="!messages.length" class="home">
        <div class="orbwrap"><div class="orb"></div></div>
        <h2 class="hello">Hello, {{ firstName }}</h2>
        <h1 class="ask">How can I assist you today?</h1>
        <Composer @send="send()" @models="showModels = true" />
        <!-- feature cards: switch on a chat-bar tool and start the request (your chats are in the sidebar / History) -->
        <div class="cards four">
          <button v-for="(c, i) in cards" :key="c.k" class="qc" :class="{ on: c.active() }" :style="{ animationDelay: .35 + i * .08 + 's' }" @click="useCard(c)">
            <span class="qi">{{ c.e }}</span><b>{{ c.h }}</b><small>{{ c.t }}</small>
          </button>
        </div>
      </div>
      <div v-else class="thread">
        <!-- connection status -->
        <transition name="drop">
          <div v-if="!online" class="netbar off">⚠️ You are offline. Messages will wait until the connection is back.</div>
          <div v-else-if="failedCount" class="netbar on">✓ Back online · {{ failedCount }} message{{ failedCount > 1 ? 's' : '' }} not sent
            <button :disabled="chat.busy" @click="resendAll">↻ Resend</button></div>
        </transition>
        <transition-group name="msg">
          <div v-for="m in messages" :key="m.id" class="m" :class="m.role">
            <div v-if="m.role === 'assistant'" class="aav"></div>
            <div class="body">
              <!-- attachments: small thumbnails like ChatGPT (click = full size) -->
              <div v-if="m.files?.length" class="files">
                <template v-for="f in m.files" :key="f.name">
                  <CanvasImg v-if="f.type?.startsWith('image') && f.url" :src="f.url" class="mimg" :alt="f.name" @click="lightbox = f.url" />
                  <a v-else class="fcard" href="#" :title="'Open ' + f.name" @click.prevent="openFile(f)"><span>📄</span><div><b>{{ f.name }}</b><small>{{ (f.name.split('.').pop() || 'file').toUpperCase() }}</small></div></a>
                </template>
              </div>
              <!-- generated images -->
              <div v-if="m.images?.length" class="files gen"><CanvasImg v-for="u in m.images" :key="u" :src="u" class="mimg big" alt="Generated image" @click="lightbox = u" /></div>
              <!-- edit box for your own message -->
              <div v-if="editing === m.id" class="editbox">
                <textarea v-model="editText" rows="3" v-focus @keydown.enter.exact.prevent="saveEdit(m)" @keydown.esc="editing = null"></textarea>
                <div class="eb"><button class="ghost" @click="editing = null">Cancel</button><button class="save" :disabled="!editText.trim() || chat.typing" @click="saveEdit(m)">Save & send</button></div>
              </div>
              <div v-else class="bubble" :class="{ error: m.error, failed: m.failed }" v-html="render(m.content)"></div>
              <p v-if="m.edited && editing !== m.id" class="edited">edited</p>
              <p v-if="m.used?.length" class="used">{{ m.used.join(' · ') }}</p>
              <div v-if="m.sources?.length" class="srcs"><span>Sources</span><a v-for="(x, i) in m.sources" :key="x.url" :href="x.url" target="_blank" rel="noopener">{{ i + 1 }}. {{ x.title }}</a></div>
              <!-- message not sent because the connection dropped -->
              <div v-if="m.failed" class="failbar"><Icon name="help" :size="14"/> Not sent<button @click="resend(m)" :disabled="chat.busy">↻ Resend</button></div>
              <div v-else-if="m.content && editing !== m.id" class="tools">
                <button @click="copy(m.content)"><Icon name="copy" :size="14"/> Copy</button>
                <button v-if="!m.error" @click="saveLib(m)" :title="m.role === 'user' ? 'Save as prompt' : 'Save to library'"><Icon name="folder" :size="14"/> Save</button>
                <button v-if="m.role === 'user'" :disabled="chat.busy" @click="startEdit(m)"><Icon name="edit" :size="14"/> Edit</button>
                <button v-if="m.error" class="hl" :disabled="chat.busy" @click="resendId(m.retryOf)">↻ Retry</button>
                <button v-if="m.role === 'assistant' && !m.error && m.id === lastReplyId" :disabled="chat.busy" @click="cont">⏵ Continue</button>
                <button class="del" @click="delMsg(m)"><Icon name="trash" :size="14"/></button>
                <small v-if="m.role === 'assistant' && !m.error">{{ modelName(m.model) }}</small>
              </div>
            </div>
          </div>
        </transition-group>
        <div v-if="chat.typing" class="m assistant"><div class="aav spin"></div><div class="typing"><i></i><i></i><i></i><span v-if="chat.status" class="stat">{{ chat.status }}</span></div></div>
      </div>
    </div>

    <div v-if="messages.length && !(chat.active?.locked && !chat.unlocked[chat.active.id])" class="bottomc"><Composer compact @send="send()" @models="showModels = true" /></div>
    <footer v-else>
      <span>Nyx can make mistakes. Check important info.</span>
    </footer>

    <Teleport to="body">
      <div v-if="lightbox" class="lightbox" @click.self="lightbox = null">
        <button class="xbtn lbx" title="Close" @click="lightbox = null">✕</button>
        <CanvasImg :src="lightbox" fit="contain" alt="" />
        <a class="lbd" :href="lightbox" download target="_blank">⬇ Download</a>
      </div>
    </Teleport>
    <Teleport to="body">
      <div v-if="filePrev" class="fpv-bg" @click.self="filePrev = null">
        <div class="fpv">
          <div class="fpv-h"><b>📄 {{ filePrev.name }}</b><small>{{ filePrev.text.length.toLocaleString() }} characters</small><button class="fpv-d" @click="downloadFile(filePrev.f)">⬇ Download</button><button class="fpv-x" @click="filePrev = null">✕</button></div>
          <pre>{{ filePrev.text }}</pre>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { copyText } from '../lib/copy'
import CanvasImg from '../components/CanvasImg.vue'
import { useLibrary } from '../store/library'
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import Composer from '../components/Composer.vue'
import { cs } from '../store/composer'
import { prettyModel } from '../lib/parse'
import { stripContext, fileText } from '../lib/tools'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { theme, toggleTheme } from '../lib/theme'
import { useChat, readPicks, savePick } from '../store/chat'
import { useAuth } from '../store/auth'
import { useUi } from '../store/ui'
const chat = useChat(), auth = useAuth(), ui = useUi(), route = useRoute(), router = useRouter()
const box = ref(null), showModels = ref(false), more = ref(false), mq = ref('')
const draftModel = ref(readPicks().last || chat.settings.defaultModel)
const messages = computed(() => chat.active?.messages || [])
const modelId = computed(() => chat.freeModel(chat.active ? chat.active.model : draftModel.value))
const currentModel = computed(() => chat.models.find(m => m.id === modelId.value))
const models = computed(() => chat.models.filter(m => (m.name + ' ' + m.provider).toLowerCase().includes(mq.value.toLowerCase())))
const modelName = id => chat.models.find(x => x.id === id)?.name || (id ? prettyModel(id) : '')
const firstName = computed(() => auth.user?.name?.split(' ')[0] || 'there')
// Home cards = shortcuts to the chat-bar tools (they really run: see lib/tools.js + the chat store)
const cards = [
  { k: 'code', e: '🧑‍💻', h: 'Code writer', t: 'Write, fix or explain code', prefix: 'Write code: ', modes: { think: true } },
  { k: 'web', e: '🌐', h: 'Web search', t: 'Answers with sources', prefix: '', modes: { web: true } },
  { k: 'image', e: '🖼️', h: 'Create image', t: 'Turn words into a picture', prefix: '', modes: { image: true } },
  { k: 'deep', e: '🔭', h: 'Deep research', t: 'A detailed report', prefix: '', modes: { deep: true } }
].map(c => ({ ...c, active: () => Object.keys(c.modes).every(m => cs[m]) && (!c.prefix || cs.text.startsWith(c.prefix)) }))
function useCard(c) {
  const on = c.active()
  for (const m of Object.keys(c.modes)) cs[m] = !on
  if (c.prefix) cs.text = on ? cs.text.replace(c.prefix, '') : (cs.text.startsWith(c.prefix) ? cs.text : c.prefix + cs.text)
  nextTick(() => { const t = document.querySelector('.composer textarea'); t?.focus(); t?.setSelectionRange(t.value.length, t.value.length) })
}

const vClickOut = { mounted(el, b) { el._h = e => !el.contains(e.target) && b.value(); document.addEventListener('click', el._h) }, unmounted(el) { document.removeEventListener('click', el._h) } }

const go = id => (id ? chat.openChat(String(id)) : (chat.activeId = null))
onMounted(() => { go(route.params.id); scroll() })
watch(() => route.params.id, go)
watch(() => chat.ready, r => r && route.params.id && go(route.params.id))
watch(() => messages.value.map(m => m.content.length).join(), scroll)
watch(() => chat.typing, scroll)
// jump to the newest message – but never on the empty home screen (that pushed the chat bar up)
async function scroll() { await nextTick(); if (!messages.value.length) { if (box.value) box.value.scrollTop = 0; return } box.value?.scrollTo({ top: box.value.scrollHeight, behavior: 'smooth' }) }
function pick(id) { if (chat.active) chat.setChatModel(chat.active.id, id); else { draftModel.value = id; savePick(null, id) } showModels.value = false }

let sending = false   // Enter pressed twice quickly must not make two chats
async function send(t) {
  if (sending) return
  sending = true
  try { await sendOnce(t) } finally { sending = false }
}
async function sendOnce(t) {
  let msg = (t ?? cs.text).trim(); if ((!msg && !cs.files.length) || chat.busy) return   // one message at a time
  if (msg.length > 4000) return ui.toast(`Your message is ${msg.length} characters. The server allows 4000 – please shorten it.`, 'error')
  let c = chat.active
  if (!c) {
    try { c = await chat.createChat({ title: msg.slice(0, 40) || 'New chat', model: modelId.value }) } catch (e) { return ui.toast(e.message, 'error') }
    router.replace('/chat/' + c.id)
  }
  const f = [...cs.files]; cs.text = ''; cs.files = []
  // chat-bar features that are on (they really run in the store: image service, web search, …)
  const modes = { image: cs.image && !!msg, web: cs.web, deep: cs.deep, think: cs.think }
  // tools are used for THIS message only (like ChatGPT), so later messages call only the message API
  cs.image = false; cs.web = false; cs.deep = false; cs.think = false
  chat.send(msg, f, c, { modes })
}
// Copy works in the browser (also on http://10.0.x.x where navigator.clipboard is blocked)
// POST /v1/library: your message = prompt, AI reply = text
// open an attached file (from the message or from the Library after refresh)
const filePrev = ref(null)
async function openFile(f) {
  const txt = f.text || fileText(f)
  if (txt) { filePrev.value = { name: f.name, text: txt, f }; return }   // show the text the AI got from the file
  return downloadFile(f)
}
async function downloadFile(f) {
  const lib = useLibrary(); lib.load(false)
  const it = f.libId && lib.items.find(i => i.id === f.libId)
  const url = typeof f.url === 'string' && f.url ? f.url : it ? await lib.urlFor(it) : null
  if (!url) return ui.toast('This file is no longer in your Library', 'error')
  const a = document.createElement('a'); a.href = url; a.download = f.name; a.click()
}
async function saveLib(m) {
  const lib = useLibrary(); lib.load(false)
  try { await lib.saveFromChat(stripContext(m.content), m.role === 'user' ? 'prompt' : 'text'); ui.toast(m.role === 'user' ? 'Prompt saved to Library' : 'Saved to Library') }
  catch (e) { ui.toast(e.message, 'error') }
}
function copy(t) {
  const plain = t.replace(/^(\[[^\]]+\]\s*)+/, '')
  const done = () => ui.toast('Copied')
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(plain).then(done, () => fallbackCopy(plain, done))
  fallbackCopy(plain, done)
}
function fallbackCopy(t, done) { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done() } catch { ui.toast('Could not copy', 'error') } a.remove() }

// ---- edit / delete / resend / continue (all go through the API in the chat store) ----
const editing = ref(null), editText = ref('')
const activeProject = computed(() => chat.active?.projectId ? chat.projects.find(p => p.id === chat.active.projectId) : null)
const lightbox = ref(null)   // full-size image viewer
const escClose = (e) => { if (e.key === 'Escape') { lightbox.value = null; filePrev.value = null; showModels.value = false; more.value = false; editing.value = null } }
onMounted(() => addEventListener('keydown', escClose)); onUnmounted(() => removeEventListener('keydown', escClose))
const vFocus = { mounted: el => { el.focus(); el.setSelectionRange(el.value.length, el.value.length) } }
function startEdit(m) { editing.value = m.id; editText.value = m.content.replace(/^(\[[^\]]+\]\s*)+/, '') }
async function saveEdit(m) {
  const t = editText.value.trim(); if (!t) return
  editing.value = null
  try { await chat.editMessage(chat.active, m.id, t) } catch (e) { ui.toast(e.message, 'error') }
}
async function delMsg(m) {
  if (!confirm('Delete this message?')) return
  try { await chat.deleteMessage(chat.active, m.id); ui.toast('Message deleted') } catch (e) { ui.toast(e.message, 'error') }
}
const resend = (m) => chat.resend(chat.active, m.id)
const resendId = (id) => id && chat.resend(chat.active, id)
const cont = () => chat.continueReply(chat.active)
const lastReplyId = computed(() => [...messages.value].reverse().find(m => m.role === 'assistant' && !m.error)?.id)
const failedCount = computed(() => messages.value.filter(m => m.failed).length)
async function resendAll() { for (const m of messages.value.filter(x => x.failed)) await chat.resend(chat.active, m.id) }
// online / offline
const online = ref(navigator.onLine)
const goOnline = () => { online.value = true; if (failedCount.value) ui.toast('Back online – you can resend your message') }
const goOffline = () => (online.value = false)
onMounted(() => { addEventListener('online', goOnline); addEventListener('offline', goOffline) })
onUnmounted(() => { removeEventListener('online', goOnline); removeEventListener('offline', goOffline) })
function copyLink() { copyText(location.href).then(ok => ui.toast(ok ? 'Link copied' : 'Could not copy', ok ? undefined : 'error')) }
function rename() { const t = prompt('Chat name', chat.active.title); if (t) chat.renameChat(chat.active.id, t); more.value = false }
async function del() { if (!confirm('Delete this chat?')) return; more.value = false; try { await chat.deleteChat(chat.active.id); router.push('/chat'); ui.toast('Chat deleted') } catch (e) { ui.toast(e.message, 'error') } }
async function duplicate() { more.value = false; try { const c = await chat.duplicateChat(chat.active.id); ui.toast('Chat duplicated'); router.push('/chat/' + c.id) } catch (e) { ui.toast(e.message, 'error') } }
async function lock() { more.value = false; try { await chat.lockChat(chat.active.id); ui.toast('Chat locked') } catch (e) { ui.toast(e.message, 'error') } }
const code = ref(''), unlockErr = ref(''), unlocking = ref(false)
async function unlock() { unlockErr.value = ''; unlocking.value = true; try { await chat.unlockChat(chat.active.id, code.value); code.value = '' } catch (e) { unlockErr.value = e.message } unlocking.value = false }
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }
function render(s = '') {
  let x = esc(s).replace(/```(\w*)\n?([\s\S]*?)```/g, (_, l, c) => `<pre><code>${c}</code></pre>`)
  x = x.replace(/`([^`]+)`/g, '<code class="ic">$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')
  return x.replace(/\n/g, '<br>')
}

</script>

<style scoped>
@media(max-height:720px) and (min-width:861px){.cards{display:none}}
@media(max-width:860px){.scroll.homeMode{overflow-y:auto}}
.chat{height:100%;display:flex;flex-direction:column;position:relative}
header{display:flex;justify-content:space-between;align-items:center;padding:30px 30px 10px;gap:10px}
.msel{position:relative;z-index:60}
header{position:relative;z-index:50}
.mlist{z-index:61!important}
.mbtn{display:flex;align-items:center;gap:9px;height:38px;padding:0 12px;box-shadow:4px 4px 9px #cbcbce,-4px -4px 9px #f7f7f7;border-radius:10px;font-size:15px;font-weight:500;transition:.2s}
.mbtn:hover{border-color:#cdbdf5}
.mdot{width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#efe4ff,#b693ff 70%)}
.mlist{position:absolute;top:calc(100% + 8px);left:0;width:300px;background:#ededef;border:1px solid #dcdce0;border-radius:14px;padding:8px;box-shadow:0 20px 50px -15px rgba(60,30,120,.25);z-index:30}
.mlist.right{left:auto;right:0}.mlist.small{width:220px}
.mlist input{width:100%;padding:9px 12px;border:1px solid #e0dde6;border-radius:9px;outline:none;font-size:14px;margin-bottom:6px}
.ms{max-height:320px;overflow-y:auto}
.mlist button{display:flex;align-items:center;gap:9px;width:100%;text-align:left;padding:9px 11px;border-radius:9px;font-size:14px;transition:.15s}
.ms button{flex-direction:column;align-items:flex-start;gap:1px}
.mlist button:hover,.mlist button.on{background:#e6e1f1}
.ms small{color:#999;font-size:12px}.mlist .red{color:#e0384b}
.mlist .sub{font-size:11px;color:#999;padding:6px 11px 0;text-transform:uppercase;letter-spacing:.4px}.mlist .sub button{text-transform:none;letter-spacing:0;color:#222;font-size:14px;padding-left:0}
.drop-enter-active,.drop-leave-active{transition:.2s}.drop-enter-from,.drop-leave-to{opacity:0;transform:translateY(-6px)}
.hr{display:flex;align-items:center;gap:12px}
.hb{height:40px;display:inline-flex;align-items:center;gap:9px;padding:0 15px;border:none;border-radius:10px;font-size:15px;font-weight:500;transition:.2s;background:#e8e8e8;box-shadow:4px 4px 9px #cbcbce,-4px -4px 9px #f7f7f7;justify-content:center}
.hb:hover{color:#8b62ea}
.hb.plain{border:none;padding:0 8px;background:none}.hb.sq{width:40px;padding:0}
.hb.dark{background:#0e0e10;color:#fff;border-color:#0e0e10}.hb.dark:hover{background:#2a2830}
.w{width:100%}
.scroll{flex:1;overflow-y:auto}
/* home: centred when there is room, scrolls when the screen is short (e.g. DevTools open, phones) */
.scroll.homeMode{display:flex;flex-direction:column;overflow-y:auto}
.scroll.homeMode>.home{flex-shrink:0;padding-top:12px;padding-bottom:12px}
.home{width:100%;max-width:820px;margin:auto;padding:0 24px;text-align:center}
.orbwrap{width:300px;height:clamp(80px,19vh,170px);margin:0 auto;display:grid;place-items:center}
.orb{width:clamp(70px,15vh,150px);height:clamp(70px,15vh,150px);border-radius:50%;position:relative;
 background:radial-gradient(circle at 50% 55%,#f3ecff 0%,#d8c4ff 35%,#b18cff 60%,rgba(177,140,255,.0) 72%);filter:blur(1px);
 box-shadow:0 0 60px 10px rgba(180,140,255,.35);animation:orb 6s ease-in-out infinite}
.orb::before,.orb::after{content:'';position:absolute;inset:-6px;border-radius:50%;border:5px solid transparent;border-top-color:rgba(190,150,255,.55);border-left-color:rgba(220,200,255,.5);filter:blur(5px);animation:spin 5s linear infinite}
.orb::after{inset:6px;border-top-color:transparent;border-right-color:rgba(160,110,255,.6);border-bottom-color:rgba(230,210,255,.6);animation-duration:7s;animation-direction:reverse}
@keyframes orb{0%,100%{transform:scale(1) translateY(0)}50%{transform:scale(1.06) translateY(-6px);box-shadow:0 0 80px 18px rgba(180,140,255,.45)}}
.orb.sm{width:80px;height:80px;margin:0 auto 14px}
.hello{font-size:clamp(24px,4.4vh,40px);font-weight:600;letter-spacing:-1px;background:linear-gradient(90deg,#c7a6ff,#9b7ae8,#c7a6ff);background-size:200%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:fadeUp .7s .1s both,shine 5s linear infinite}
@keyframes shine{to{background-position:200% 0}}
.ask{font-size:clamp(24px,4.4vh,40px);font-weight:600;letter-spacing:-1.2px;margin:2px 0 clamp(16px,5vh,56px);animation:fadeUp .7s .2s both}
@keyframes fadeUp{from{opacity:0;transform:translateY(18px)}}
.cards{position:relative;z-index:1;display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:clamp(14px,3vh,24px);text-align:left}
.qc{text-align:left;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:20px 20px 22px;border:1px solid transparent;border-radius:16px;background:#e8e8e8;box-shadow:7px 7px 16px #c9c9cc,-7px -7px 16px #f8f8f8;transition:.3s;animation:fadeUp .6s both;color:#222}
.qc:hover{transform:translateY(-4px);color:#7c5ce0;box-shadow:10px 14px 24px #c4c4c4,-8px -8px 18px #fff}
.qc svg{color:#8f6cf0}.qc b{font-size:15.5px;font-weight:600;margin-top:20px}.qc small{color:#a29fab;font-size:13px;line-height:1.4}
.thread{max-width:780px;margin:0 auto;padding:20px 24px}
.m{display:flex;gap:12px;margin-bottom:24px}
.m.user{justify-content:flex-end}
.aav{width:30px;height:30px;border-radius:50%;flex-shrink:0;background:radial-gradient(circle at 40% 40%,#f3ecff,#b18cff 75%);box-shadow:0 0 14px rgba(177,140,255,.6)}
.aav.spin{animation:orb 1.5s ease-in-out infinite}
.body{max-width:82%;display:flex;flex-direction:column;gap:6px}
.m.user .body{align-items:flex-end}
.bubble{font-size:15px;line-height:1.7;color:#1d1b22;word-wrap:break-word}
.m.user .bubble{background:#e8e8e8;box-shadow:4px 4px 10px #cbcbce,-4px -4px 10px #f7f7f7;padding:11px 16px;border-radius:18px 18px 4px 18px}
.m.assistant .bubble{padding-top:3px}.bubble.error{color:#e0384b}
.bubble :deep(pre){background:#16141c;color:#eee;border-radius:12px;padding:14px;overflow-x:auto;margin:10px 0;font-size:13px}
.bubble :deep(.ic){background:#f1eff6;padding:2px 6px;border-radius:5px;font-size:13px}
.tools{display:flex;gap:4px;align-items:center;opacity:0;transition:.2s}.m:hover .tools{opacity:1}
.tools button{display:flex;align-items:center;gap:5px;font-size:12.5px;padding:5px 9px;border-radius:7px;color:#888}.tools button:hover{background:#f4f2f8;color:#222}
.tools small{color:#aaa;font-size:11px}
.typing{display:flex;gap:5px;padding:10px 0}
.typing i{width:8px;height:8px;border-radius:50%;background:#b18cff;animation:bounce 1.2s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}
@keyframes bounce{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-7px);opacity:1}}
.msg-enter-active{transition:all .4s cubic-bezier(.34,1.56,.64,1)}.msg-enter-from{opacity:0;transform:translateY(16px)}
.bottomc{padding:6px 24px 18px}.bottomc :deep(.composer){max-width:780px;margin:0 auto}
footer{display:flex;justify-content:center;align-items:center;padding:8px 28px 16px;flex-shrink:0;position:relative;font-size:13px;color:#8d8a99}
footer a{color:#9b7ae8;text-decoration:underline}
.fb{position:absolute;right:28px;bottom:14px;display:flex;gap:12px}
.round{width:40px;height:40px;border-radius:50%;box-shadow:4px 4px 9px #cbcbce,-4px -4px 9px #f7f7f7;display:grid;place-items:center;color:#444;transition:.2s}.round:hover{background:#f5f1ff;border-color:#cdbdf5}
.up{text-align:center;background:var(--neu)}.up h3{font-size:22px}.up p{color:#888;margin:8px 0 16px;font-size:14px}.price{margin-bottom:18px;color:#888}.price b{font-size:32px;color:#111}
@media(max-width:860px){header{padding:16px 14px 6px 60px}.hide-sm{display:none}.hb{padding:0 11px}.hello,.ask{font-size:27px}.ask{margin-bottom:28px}.cards{position:relative;z-index:1;grid-template-columns:1fr}.orbwrap{height:140px}.orb{width:110px;height:110px}footer{flex-direction:column;gap:10px}.fb{position:static}}

:deep(.plusb){width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#333;transition:.25s}
:deep(.plusb:hover){background:#d8d8db}:deep(.plusb.on){background:#141218;color:#fff;transform:rotate(45deg)}
:deep(.plusmenu){position:absolute;left:6px;bottom:calc(100% + 8px);width:min(560px,calc(100% - 12px));max-height:min(320px,38vh);overflow-y:auto;background:#f1f1f3;border:1px solid #dcdce0;border-radius:18px;padding:8px;z-index:40;box-shadow:0 24px 50px -18px rgba(40,20,80,.35);animation:menuIn .22s cubic-bezier(.2,.8,.2,1)}
:deep(.plusmenu.up){top:auto;bottom:calc(100% + 8px)}
@keyframes menuIn{from{opacity:0;transform:translateY(-6px) scale(.98)}}
:deep(.pm){display:flex;align-items:center;gap:14px;width:100%;text-align:left;padding:10px 12px;border-radius:12px;font-size:15px;transition:.15s}
:deep(.pm:hover){background:#e2e2e5}:deep(.pm.act){background:#ebe2ff}
:deep(.pm .pi){width:22px;display:grid;place-items:center;font-weight:800;font-size:13px;color:#555}
:deep(.pm b){font-weight:500;white-space:nowrap}:deep(.pm small){color:#8d8a99;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
:deep(.pm em){font-style:normal;font-size:14px;color:#222;margin-left:auto}:deep(.pm em.chk){color:#8b62ea;font-weight:800}
:deep(.sep){height:1px;background:#dcdce0;margin:6px 8px}
:deep(.chips){display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
:deep(.chip){display:inline-flex;align-items:center;gap:6px;padding:5px 6px 5px 11px;border-radius:20px;background:#ebe2ff;color:#7a52e0;font-size:13px;font-weight:500;animation:menuIn .2s}
:deep(.chip button){width:18px;height:18px;border-radius:50%;font-size:10px;color:#7a52e0}:deep(.chip button:hover){background:#d9c9ff}
.sheet{background:#ececee;border-radius:20px;max-width:520px}.sheet.wide{max-width:620px}.sheet h3{margin-bottom:14px}
.lp{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px;max-height:360px;overflow-y:auto}
.lp button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px;border-radius:12px;background:#e8e8e8;box-shadow:4px 4px 9px #cbcbce,-4px -4px 9px #f7f7f7}
.lp img,.lp canvas{width:100%;height:80px;object-fit:cover;border-radius:8px}.lp .fi{font-size:40px;height:80px;display:grid;place-items:center}
.lp small{font-size:12px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.muted{color:#888;font-size:14px}
canvas{width:100%;border-radius:12px;background:var(--neu);touch-action:none;cursor:crosshair;box-shadow:inset 2px 2px 6px rgba(0,0,0,.1)}
.srow{display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:10px}
.cols{display:flex;gap:8px}.cols button{width:24px;height:24px;border-radius:50%}.cols button.on{outline:3px solid #fff;outline-offset:1px;transform:scale(1.15)}
.locked{margin:auto;text-align:center;padding:40px 20px;color:#4a4a4a}
.lk{width:70px;height:70px;border-radius:50%;margin:0 auto 16px;display:grid;place-items:center;color:#8f6cf0;background:#e8e8e8;box-shadow:6px 6px 14px #c6c6c6,-6px -6px 14px #fff}
.locked h2{font-size:22px}.locked p{color:#8d8a99;margin:6px 0 18px}
.locked form{display:flex;gap:10px;justify-content:center}
.locked input{width:150px;text-align:center;letter-spacing:8px;font-size:18px;padding:10px;border:none;border-radius:12px;background:#e8e8e8;outline:none;box-shadow:inset 4px 4px 8px #cbcbcb,inset -4px -4px 8px #fff}
.go2{padding:0 18px;border-radius:12px;color:#fff;font-weight:600;background:linear-gradient(135deg,#b893ff,#8f6cf0)}.go2:disabled{opacity:.5}
.uerr{color:#e0384b!important;font-size:14px}
.spinner.dark{border-color:rgba(143,108,240,.25);border-top-color:#8f6cf0;display:inline-block}
.nomod{color:#999;font-size:13px;padding:10px}
/* phones */
@media(max-width:600px){
  .chat{height:100%}
  header{padding:12px 10px 4px 58px;gap:6px}
  .mbtn{max-width:52vw;font-size:14px;padding:0 10px}.mbtn{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
  .hr{gap:6px}.hb.sq{width:36px;height:36px}
  .home{padding:0 14px}.hello,.ask{font-size:24px;letter-spacing:-.6px}.ask{margin-bottom:20px}
  .orbwrap{height:110px}.orb{width:84px;height:84px}
  .cards{gap:10px;margin-top:16px}.qc{padding:14px 16px}.qc b{margin-top:8px}
  .thread{padding:14px 12px}.body{max-width:90%}.m{gap:8px}
  .bottomc{padding:4px 10px 10px}
  footer{padding:6px 14px 10px;font-size:12px;text-align:center}
  .mlist{width:min(300px,86vw)}
}
.editbox{width:min(560px,80vw);background:#e8e8e8;border-radius:16px;padding:10px;box-shadow:inset 3px 3px 8px #cbcbce,inset -3px -3px 8px #f7f7f7}
.editbox textarea{width:100%;border:none;outline:none;resize:vertical;background:none;font:inherit;font-size:15px;line-height:1.5;color:#222}
.eb{display:flex;justify-content:flex-end;gap:8px;margin-top:6px}
.eb button{padding:7px 14px;border-radius:10px;font-size:13.5px;font-weight:600}
.eb .ghost{background:#e8e8e8;box-shadow:3px 3px 7px #cacaca,-3px -3px 7px #fff}
.eb .save{color:#fff;background:linear-gradient(135deg,#b893ff,#8f6cf0)}.eb .save:disabled{opacity:.5}
.edited{font-size:11px;color:#aaa;margin-top:-2px}
.bubble.failed{opacity:.6;outline:1.5px dashed #e0384b;outline-offset:2px}
.failbar{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#e0384b;font-weight:500}
.failbar button,.netbar button{margin-left:6px;padding:4px 11px;border-radius:14px;font-size:12.5px;font-weight:600;color:#fff;background:linear-gradient(135deg,#b893ff,#8f6cf0)}
.failbar button:disabled,.netbar button:disabled{opacity:.5}
.tools .hl{color:#8f6cf0;font-weight:600}.tools .del:hover{color:#e0384b}.tools button:disabled{opacity:.4}
.m.user .tools{justify-content:flex-end}
.netbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:center;gap:6px;margin:0 auto 14px;padding:8px 14px;border-radius:12px;font-size:13.5px;font-weight:500;width:fit-content;max-width:100%}
.netbar.off{background:#fde8ea;color:#b4232f}.netbar.on{background:#efe6ff;color:#6d4fd6}
@media(max-width:860px){.tools{opacity:1}}
.recent{margin-top:clamp(14px,3vh,24px);margin-bottom:-8px;text-align:left;font-size:12.5px;font-weight:600;color:#8d8a99;text-transform:uppercase;letter-spacing:.5px}
.qc b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.files{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}
.m.user .files{justify-content:flex-end}
.mimg{width:auto;max-width:220px;max-height:220px;border-radius:16px;object-fit:cover;cursor:zoom-in;display:block;box-shadow:3px 3px 8px #cacaca,-3px -3px 8px #fff;transition:.2s}
.mimg:hover{transform:scale(1.02)}
.mimg.big{max-width:min(380px,70vw);max-height:380px}
.fcard{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:14px;background:#e8e8e8;color:#222;max-width:260px;box-shadow:3px 3px 8px #cacaca,-3px -3px 8px #fff}
.fcard span{font-size:24px}.fcard b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:180px}.fcard small{color:#888;font-size:11.5px}
.used{font-size:11.5px;color:#8f6cf0;font-weight:500}
.srcs{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:2px}
.srcs span{font-size:12px;color:#999;font-weight:600}
.srcs a{font-size:12px;padding:3px 10px;border-radius:12px;background:#efe6ff;color:#6d4fd6;text-decoration:none;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.srcs a:hover{background:#e2d4ff}
.stat{margin-left:8px;font-size:13px;color:#8d8a99;align-self:center}
.lightbox{position:fixed;inset:0;z-index:600;background:rgba(10,8,16,.85);display:grid;place-items:center;padding:30px;animation:fdin .2s}
@keyframes fdin{from{opacity:0}}
.lightbox img,.lightbox canvas{max-width:92vw;max-height:84vh;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.lbx{position:absolute;top:18px;right:18px;background:rgba(255,255,255,.15);color:#fff}.lbx:hover{background:rgba(255,255,255,.3);color:#fff}
.lbd{position:absolute;bottom:22px;color:#fff;font-size:14px;padding:8px 16px;border-radius:20px;background:rgba(255,255,255,.15)}
.hl-left{display:flex;align-items:center;gap:10px;min-width:0}
.pcrumb{display:flex;align-items:center;gap:7px;height:38px;padding:0 12px;border-radius:10px;font-size:14px;font-weight:600;color:#555;background:#e8e8e8;box-shadow:4px 4px 9px #cacaca,-4px -4px 9px #fff;white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis}
.pcrumb i{width:10px;height:10px;border-radius:3px;flex-shrink:0}.pcrumb:hover{color:#7c5ce0}
@media(max-width:600px){.pcrumb{max-width:90px;padding:0 8px;font-size:12.5px}}
.cards.four{grid-template-columns:repeat(4,1fr)}
.qc .qi{font-size:24px;line-height:1}
.qc.on{color:#7c5ce0;box-shadow:inset 4px 4px 9px #cbcbce,inset -4px -4px 9px #fff}
@media(max-width:1000px){.cards.four{grid-template-columns:repeat(2,1fr)}}
.thb{display:flex;align-items:center;gap:7px;width:auto!important;padding:0 14px!important;font-size:14px;font-weight:600;color:#6b5aa6}.thb .ti{font-size:16px}
:global(html[data-theme="dark"]) .thb .ti{filter:invert(1) hue-rotate(180deg)}
@media (max-width:640px){.thb .tl{display:none}}
.fpv-bg{position:fixed;inset:0;z-index:600;background:rgba(20,16,30,.45);display:grid;place-items:center;padding:20px}
.fpv{width:min(820px,100%);max-height:86vh;display:flex;flex-direction:column;background:#ececef;border-radius:20px;box-shadow:0 30px 80px rgba(0,0,0,.35);overflow:hidden}
.fpv-h{display:flex;align-items:center;gap:12px;padding:16px 18px;border-bottom:1px solid #d6d4dd}.fpv-h b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fpv-h small{color:#8a8794}
.fpv-d{padding:7px 12px;border-radius:10px;background:#e0dcef;font-weight:600;font-size:13px}.fpv-x{width:32px;height:32px;border-radius:10px}.fpv-x:hover{background:#dcdce2}
.fpv pre{margin:0;padding:18px 22px;overflow:auto;white-space:pre-wrap;font:14px/1.6 inherit;color:#26232e}
</style>
