<template>
  <div class="it" :class="{ act: active, menu: open }" @click="$emit('open', c.id)">
    <input v-if="editing" v-model="t" class="ed" v-focus @click.stop @keyup.enter="save" @keyup.esc="editing = false" @blur="save" />
    <span v-else class="tt">{{ c.title }}</span>
    <Icon v-if="c.locked" name="lock" :size="14" class="lki"/>
    <button class="pin" :class="{ is: pinned }" :data-tip="pinned ? 'Unpin' : 'Pin'" @click.stop="act('pin')"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg></button>
    <button class="dots" :class="{ on: open }" data-tip="More" @click.stop="toggle($event)">⋯</button>
    <Teleport to="body">
      <div v-if="open" class="cmenu" :style="pos" @click.stop v-click-out="close">
        <button @click="act('pin')"><span class="ci">📌</span>{{ pinned ? 'Unpin' : 'Pin' }}<kbd>P</kbd></button>
        <button @click="act('rename')"><Icon name="edit" :size="17"/>Rename<kbd>R</kbd></button>
        <button @click="act('share')"><span class="ci">⤴</span>Share</button>
        <button v-if="!c.locked" @click="act('lock')"><Icon name="lock" :size="17"/>Lock</button>
        <div class="sub" @mouseenter="sub = true" @mouseleave="sub = false">
          <button @click="sub = true"><Icon name="folder" :size="17"/>Move to project<em>›</em></button>
          <div v-if="sub" class="cmenu side">
            <button v-for="p in chat.projects" :key="p.id" :class="{ cur: p.id === c.projectId }" @click="act('move', p.id)"><i class="pd" :style="{ background: p.color }"></i>{{ p.name }}</button>
            <button v-if="c.projectId" @click="act('move', null)"><span class="ci">↩</span>Remove from project</button>
            <p v-if="!chat.projects.length" class="fe">No projects yet</p>
          </div>
        </div>
        <button @click="act('archive')"><span class="ci">🗄️</span>Archive<kbd>A</kbd></button>
        <div class="sep"></div>
        <button class="red" @click="act('delete')"><Icon name="trash" :size="17"/>Delete</button>
      </div>
    </Teleport>
  </div>
</template>
<script setup>
import { copyText } from '../lib/copy'
// One chat in the sidebar (ChatGPT style): hover -> ⋯ menu with Pin, Rename, Share, Lock, Move to project, Archive, Delete
import { ref, onUnmounted } from 'vue'
import Icon from './Icon.vue'
import { useChat } from '../store/chat'
import { useUi } from '../store/ui'
import { useRouter } from 'vue-router'
const props = defineProps({ c: Object, active: Boolean, pinned: Boolean })
const emit = defineEmits(['open', 'moved'])
const chat = useChat(), ui = useUi(), router = useRouter()
const open = ref(false), sub = ref(false), pos = ref({}), editing = ref(false), t = ref('')
const vFocus = { mounted: el => { el.focus(); el.select() } }
const vClickOut = { mounted(el, b) { el._h = e => !el.contains(e.target) && b.value(); setTimeout(() => document.addEventListener('click', el._h)) }, unmounted(el) { document.removeEventListener('click', el._h) } }
function toggle(e) {
  if (open.value) return close()
  chat.ensureProjects()
  const r = e.currentTarget.getBoundingClientRect(), h = 330
  pos.value = { left: Math.min(r.right + 6, innerWidth - 240) + 'px', top: Math.max(8, Math.min(r.top - 8, innerHeight - h - 8)) + 'px' }
  open.value = true; addEventListener('keydown', key)
}
function close() { open.value = false; sub.value = false; removeEventListener('keydown', key) }
const key = (e) => { if (e.key === 'Escape') close(); const k = e.key.toLowerCase(); if (k === 'p') act('pin'); if (k === 'r') { e.preventDefault(); act('rename') } if (k === 'a') act('archive') }
onUnmounted(close)
function save() { if (!editing.value) return; editing.value = false; const v = t.value.trim(); if (v && v !== props.c.title) chat.renameChat(props.c.id, v) }
async function act(a, arg) {
  close()
  const id = props.c.id
  try {
    if (a === 'pin') ui.toast(chat.togglePin(id) ? 'Pinned' : 'Unpinned')
    if (a === 'rename') { t.value = props.c.title; editing.value = true }
    if (a === 'share') { const url = location.origin + '/chat/' + id; if (navigator.share && window.isSecureContext) await navigator.share({ title: props.c.title, url }).catch(() => {}); else { await copyText(url); ui.toast('Link copied') } }
    if (a === 'lock') { await chat.lockChat(id); ui.toast('Chat locked') }
    if (a === 'move') { emit('moved', arg); await chat.moveToProject(id, arg); ui.toast(arg ? 'Moved to ' + chat.projects.find(p => p.id === arg)?.name : 'Removed from project') }
    if (a === 'archive') { await chat.archiveChat(id); ui.toast('Chat archived'); if (router.currentRoute.value.params.id === id) router.push('/chat') }
    if (a === 'delete') { if (!confirm('Delete this chat?')) return; await chat.deleteChat(id); ui.toast('Chat deleted'); if (router.currentRoute.value.params.id === id) router.push('/chat') }
  } catch (e) { ui.toast(e.message, 'error') }
}
</script>
<style scoped>
.it{display:flex;align-items:center;gap:8px;height:42px;padding:0 8px 0 14px;margin:2px 0;font-size:15px;cursor:pointer;border-radius:12px;transition:background-color .15s;color:#1d1b22}
.it:hover,.it.menu{background:#d9d9de}.it.act{background:#d0d0d6}
.tt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ed{flex:1;min-width:0;border:1px solid #8b5cf6;border-radius:8px;padding:5px 8px;font-size:14.5px;outline:none;background:#f3f3f5}
.pin{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:#55525e;opacity:0;flex-shrink:0;transition:.15s}
.it:hover .pin,.pin.is{opacity:1}.pin.is{color:#7c5ce0}.pin:hover{background:#c8c8cf;color:#000}
.pin,.dots{position:relative}
.pin[data-tip]:hover::after,.dots[data-tip]:hover::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);background:#2b2833;color:#fff;font-size:13px;font-weight:600;padding:6px 11px;border-radius:9px;white-space:nowrap;pointer-events:none;z-index:50;box-shadow:0 6px 16px rgba(0,0,0,.25)}
.dots.on::after{display:none}
.lki{color:#8f6cf0;flex-shrink:0}
.dots{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;font-size:18px;color:#555;opacity:0;flex-shrink:0;transition:.15s}
.it:hover .dots,.dots.on{opacity:1}.dots:hover,.dots.on{background:#c8c8cf;color:#000}
@media (hover:none){.dots{opacity:1}}
.cmenu{position:fixed;z-index:500;width:230px;padding:7px;border-radius:16px;background:#ececef;box-shadow:0 22px 50px -14px rgba(40,25,80,.4),0 0 0 1px rgba(0,0,0,.05);animation:pop .14s ease-out}
@keyframes pop{from{opacity:0;transform:scale(.96)}}
.cmenu button{display:flex;align-items:center;gap:13px;width:100%;padding:10px 12px;border-radius:10px;font-size:15px;color:#1d1b22;text-align:left}
.cmenu button:hover{background:#dcd7ea}
.cmenu kbd{margin-left:auto;font-family:inherit;font-size:12px;color:#9a97a5}
.cmenu em{margin-left:auto;font-style:normal;font-size:17px;color:#9a97a5}
.ci{width:17px;text-align:center;font-size:15px}
.cmenu .red{color:#e5484d}.cmenu .red:hover{background:#f6dcdd}
.sep{height:1px;background:#d6d4dd;margin:5px 6px}
.sub{position:relative}
.cmenu.side{position:absolute;left:calc(100% + 4px);top:-7px;max-height:300px;overflow:auto}
.pd{width:10px;height:10px;border-radius:3px;flex-shrink:0;margin:0 3px}
.cur{color:#7c5ce0!important;font-weight:600}
.fe{color:#999;font-size:13px;padding:8px 12px}
</style>
