<template>
  <div class="page-wrap">
    <h1 class="page-title">History</h1>
    <p class="page-sub">All your chats from the server, newest first.</p>
    <div class="bar">
      <input v-model="q" class="input s" placeholder="Search chats..." />
      <span class="cnt">{{ filtered.length }} chats</span>
    </div>
    <template v-for="g in groups" :key="g.label">
      <section v-if="g.items.length" class="grp">
        <h3>{{ g.label }} <em>{{ g.items.length }}</em></h3>
        <transition-group name="li" tag="div" class="list">
          <div v-for="c in g.items" :key="c.id" class="row" @click="$router.push('/chat/' + c.id)">
            <span class="ic"><Icon :name="c.locked ? 'lock' : 'history'" :size="17"/></span>
            <div class="tx"><b>{{ c.title }}</b><small>{{ time(c.updated) }}<template v-if="proj(c)"> · <i :style="{ background: proj(c).color }"></i>{{ proj(c).name }}</template></small></div>
            <button class="del" title="Delete" @click.stop="del(c)"><Icon name="trash" :size="15"/></button>
          </div>
        </transition-group>
      </section>
    </template>
    <div v-if="!filtered.length" class="empty card"><div>🕘</div><h3>No chats yet</h3><p>Start a new chat and it will show up here.</p></div>
  </div>
</template>
<script setup>
import { ref, computed } from 'vue'
import Icon from '../components/Icon.vue'
import { useChat } from '../store/chat'
import { useUi } from '../store/ui'
const chat = useChat(), ui = useUi(), q = ref('')
const filtered = computed(() => chat.listed.filter(c => c.title.toLowerCase().includes(q.value.toLowerCase())))
// Today = since 00:00 today (your local time), Yesterday, Previous 7 days, Older
const groups = computed(() => {
  const day = 864e5, d = new Date(); d.setHours(0, 0, 0, 0); const t = d.getTime()
  const g = [{ label: 'Today', items: [] }, { label: 'Yesterday', items: [] }, { label: 'Previous 7 days', items: [] }, { label: 'Older', items: [] }]
  filtered.value.forEach(c => g[c.updated >= t ? 0 : c.updated >= t - day ? 1 : c.updated >= t - 7 * day ? 2 : 3].items.push(c))
  return g
})
const time = (ms) => { const d = new Date(ms), today = new Date().toDateString() === d.toDateString(); return today ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) }
const proj = (c) => c.projectId && chat.projects.find(p => p.id === c.projectId)
async function del(c) { if (!confirm(`Delete "${c.title}"?`)) return; try { await chat.deleteChat(c.id); ui.toast('Chat deleted') } catch (e) { ui.toast(e.message, 'error') } }
</script>
<style scoped>
.bar{display:flex;align-items:center;gap:14px;margin-bottom:10px}
.s{max-width:340px;background:#e8e8e8;border:none;box-shadow:inset 4px 4px 8px #cbcbcb,inset -4px -4px 8px #fff}
.cnt{color:#7c5ce0;font-weight:600;font-size:14px}
.grp{margin-top:22px}
.grp h3{font-size:13px;text-transform:uppercase;letter-spacing:.6px;color:#8d8a99;margin-bottom:10px}
.grp h3 em{font-style:normal;margin-left:6px;padding:1px 8px;border-radius:9px;background:#dedde3;color:#666}
.list{display:flex;flex-direction:column;gap:8px}
.row{display:flex;align-items:center;gap:14px;padding:12px 16px;border-radius:14px;cursor:pointer;background:#e8e8e8;box-shadow:4px 4px 10px #cacaca,-4px -4px 10px #fff;transition:.2s}
.row:hover{transform:translateX(4px);color:#7c5ce0}
.ic{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;color:#8f6cf0;background:#e8e8e8;box-shadow:inset 2px 2px 5px #cbcbcb,inset -2px -2px 5px #fff;flex-shrink:0}
.tx{flex:1;min-width:0}.tx b{display:block;font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tx small{color:#8d8a99;font-size:12.5px;display:flex;align-items:center;gap:5px}.tx i{width:8px;height:8px;border-radius:2px;display:inline-block}
.del{padding:7px;border-radius:8px;color:#999;opacity:0;transition:.2s}.row:hover .del{opacity:1}.del:hover{color:#e0384b;background:#dedde3}
.empty{text-align:center;padding:60px 20px;color:var(--muted);margin-top:20px}.empty div{font-size:44px;margin-bottom:8px}.empty h3{color:var(--text);margin-bottom:6px}
.li-enter-active,.li-leave-active{transition:.3s}.li-enter-from,.li-leave-to{opacity:0;transform:translateX(-14px)}
@media(max-width:860px){.del{opacity:1}.bar{flex-wrap:wrap}.s{max-width:none}}
</style>
