<template>
  <button class="pdots" :class="{ on: open }" data-tip="More" @click.stop="toggle($event)">⋯</button>
  <Teleport to="body">
    <div v-if="open" class="cmenu" :style="pos" @click.stop v-click-out="close">
      <button @click="act('settings')"><Icon name="settings" :size="17"/>Project settings</button>
      <button @click="act('pin')"><svg class="si" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>{{ pinned ? 'Unpin project' : 'Pin project' }}</button>
      <button @click="act('share')"><svg class="si" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M20 15v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4"/></svg>Share project</button>
      <button @click="act('rename')"><Icon name="edit" :size="17"/>Rename project</button>
      <button @click="act('home')"><Icon name="folder" :size="17"/>Project home</button>
      <div class="sep"></div>
      <button class="red" @click="act('delete')"><Icon name="trash" :size="17"/>Delete project</button>
    </div>
    <!-- Project settings / rename -->
    <div v-if="edit" class="pm-bg" @click.self="edit = null">
      <form class="pm" @submit.prevent="save" @keydown.esc="edit = null">
        <div class="pm-top"><h3>{{ edit.only === 'name' ? 'Rename project' : 'Project settings' }}</h3><button type="button" class="x" @click="edit = null">✕</button></div>
        <label>Name</label><input v-model="edit.name" class="input" required maxlength="80" v-focus />
        <template v-if="edit.only !== 'name'">
          <label>Description</label><textarea v-model="edit.description" class="input" rows="3" placeholder="What is this project about?"></textarea>
          <label>Colour</label>
          <div class="cols"><button v-for="c in COLORS" :key="c" type="button" :class="{ on: edit.color === c }" :style="{ background: c }" @click="edit.color = c"></button></div>
        </template>
        <div class="pm-btns"><button type="button" class="btn btn-ghost" @click="edit = null">Cancel</button><button class="btn btn-primary" :disabled="saving">{{ saving ? 'Saving…' : 'Save' }}</button></div>
      </form>
    </div>
  </Teleport>
</template>
<script setup>
import { copyText } from '../lib/copy'
// ⋯ menu of a project in the sidebar (ChatGPT style)
import { ref } from 'vue'
import Icon from './Icon.vue'
import { useChat } from '../store/chat'
import { useUi } from '../store/ui'
import { useRouter } from 'vue-router'
const props = defineProps({ p: Object, pinned: Boolean })
const emit = defineEmits(['pin'])
const chat = useChat(), ui = useUi(), router = useRouter()
const COLORS = ['#8b5cf6', '#ef4444', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6', '#ec4899', '#64748b']
const open = ref(false), pos = ref({}), edit = ref(null), saving = ref(false)
const vFocus = { mounted: el => { el.focus(); el.select?.() } }
const vClickOut = { mounted(el, b) { el._h = e => !el.contains(e.target) && b.value(); setTimeout(() => document.addEventListener('click', el._h)) }, unmounted(el) { document.removeEventListener('click', el._h) } }
function toggle(e) {
  if (open.value) return close()
  const r = e.currentTarget.getBoundingClientRect()
  pos.value = { left: Math.min(r.right + 6, innerWidth - 240) + 'px', top: Math.max(8, Math.min(r.top - 8, innerHeight - 300)) + 'px' }
  open.value = true; addEventListener('keydown', esc)
}
const esc = e => e.key === 'Escape' && close()
function close() { open.value = false; removeEventListener('keydown', esc) }
async function act(a) {
  close(); const p = props.p
  try {
    if (a === 'settings') edit.value = { name: p.name, description: p.description || '', color: p.color || COLORS[0] }
    if (a === 'rename') edit.value = { name: p.name, only: 'name' }
    if (a === 'pin') emit('pin', p.id)
    if (a === 'share') { const url = location.origin + '/projects/' + p.id; if (navigator.share && window.isSecureContext) await navigator.share({ title: p.name, url }).catch(() => {}); else { await copyText(url); ui.toast('Project link copied') } }
    if (a === 'home') router.push('/projects/' + p.id)
    if (a === 'delete') { if (!confirm(`Delete project "${p.name}"? Its chats stay in Recents.`)) return; await chat.deleteProject(p.id); ui.toast('Project deleted'); if (router.currentRoute.value.path.includes(p.id)) router.push('/chat') }
  } catch (e) { ui.toast(e.message, 'error') }
}
// PATCH /v1/projects/{id}
async function save() {
  const e = edit.value, body = { name: e.name.trim() }
  if (e.only !== 'name') Object.assign(body, { description: e.description.trim(), color: e.color })
  saving.value = true
  try { await chat.updateProject(props.p.id, body); chat.saveCache(); ui.toast('Project saved'); edit.value = null }
  catch (err) { ui.toast(err.message, 'error') } finally { saving.value = false }
}
</script>
<style scoped>
.pdots{position:relative;width:28px;height:28px;border-radius:8px;display:grid;place-items:center;font-size:18px;color:#555;opacity:0;flex-shrink:0;transition:.15s}
:global(.prow:hover) .pdots,.pdots.on{opacity:1}.pdots:hover,.pdots.on{background:#c8c8cf;color:#000}
@media (hover:none){.pdots{opacity:1}}
.pdots[data-tip]:hover::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);background:#2b2833;color:#fff;font-size:13px;font-weight:600;padding:6px 11px;border-radius:9px;white-space:nowrap;pointer-events:none;z-index:50}
.pdots.on::after{display:none}
.cmenu{position:fixed;z-index:500;width:230px;padding:7px;border-radius:16px;background:#ececef;box-shadow:0 22px 50px -14px rgba(40,25,80,.4),0 0 0 1px rgba(0,0,0,.05);animation:pop .14s ease-out}
@keyframes pop{from{opacity:0;transform:scale(.96)}}
.cmenu button{display:flex;align-items:center;gap:13px;width:100%;padding:10px 12px;border-radius:10px;font-size:15px;color:#1d1b22;text-align:left}
.cmenu button:hover{background:#dcd7ea}
.ci{width:17px;text-align:center;font-size:15px}
.cmenu .red{color:#e5484d}.cmenu .red:hover{background:#f6dcdd}
.sep{height:1px;background:#d6d4dd;margin:5px 6px}
.pm-bg{position:fixed;inset:0;z-index:600;background:rgba(30,25,45,.35);display:grid;place-items:center;padding:16px}
.pm{width:min(440px,100%);background:#e8e8e8;border-radius:20px;padding:22px;box-shadow:0 30px 70px -20px rgba(0,0,0,.4);display:flex;flex-direction:column;gap:6px}
.pm-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}.pm-top h3{margin:0;font-size:19px}
.x{width:32px;height:32px;border-radius:50%;font-size:15px}.x:hover{background:#d6d6db}
.pm label{font-size:13px;font-weight:600;color:#77737f;margin-top:8px}
.cols{display:flex;gap:10px;flex-wrap:wrap;margin-top:4px}.cols button{width:28px;height:28px;border-radius:50%;border:3px solid transparent}.cols button.on{border-color:#1d1b22}
.pm-btns{display:flex;justify-content:flex-end;gap:10px;margin-top:16px}
</style>
