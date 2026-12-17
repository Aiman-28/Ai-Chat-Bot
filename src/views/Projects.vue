<template>
  <div class="page-wrap">
    <div class="hd">
      <div><h1 class="page-title">📁 Projects</h1><p class="page-sub">Group related chats together and keep work organized.</p></div>
      <button class="btn btn-primary" @click="show = true">＋ New project</button>
    </div>
    <transition-group name="grid" tag="div" class="grid">
      <div v-for="p in sortedProjects" :key="p.id" class="card pr" :style="{ '--c': p.color }" @click="$router.push('/projects/' + p.id)">
        <div class="pmw" @click.stop><span v-if="chat.projPins.includes(p.id)" class="ppn">📌</span><ProjectMenu :p="p" :pinned="chat.projPins.includes(p.id)" @pin="id => ui.toast(chat.togglePinProject(id) ? 'Project pinned' : 'Project unpinned')" /></div>
        <div class="bar"></div>
        <div class="ic">📁</div>
        <h3>{{ p.name }}</h3>
        <p>{{ p.description || 'No description' }}</p>
        <div class="ft"><span>💬 {{ chatCount(p.id) }} chats</span><button @click.stop="del(p)">🗑️</button></div>
      </div>
    </transition-group>
    <div v-if="!chat.projects.length" class="empty card"><div>🗂️</div><h3>No projects yet</h3><p>Create a project to organize your conversations.</p></div>

    <div v-if="show" class="modal-bg" @click.self="show = false">
      <form class="card modal" @submit.prevent="create">
        <div class="mtop"><h3>Create project</h3><button type="button" class="xbtn" title="Close" @click="show = false">✕</button></div>
        <label class="label">Name</label><input v-model="name" class="input" required placeholder="e.g. Final Year Project" />
        <label class="label" style="margin-top:14px">Description</label><textarea v-model="desc" class="input" rows="3" placeholder="What is this project about?"></textarea>
        <label class="label" style="margin-top:14px">Color</label>
        <div class="cols"><button type="button" v-for="c in colors" :key="c" :style="{ background: c }" :class="{ on: color === c }" @click="color = c"></button></div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:22px"><button type="button" class="btn btn-ghost" @click="show = false">Cancel</button><button class="btn btn-primary" :disabled="saving">{{ saving ? 'Creating…' : 'Create' }}</button></div>
      </form>
    </div>
  </div>
</template>
<script setup>
import ProjectMenu from '../components/ProjectMenu.vue'
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useChat } from '../store/chat'
import { useUi } from '../store/ui'
const chat = useChat(), ui = useUi()
const route = useRoute(), router = useRouter()
// sidebar "New project" opens this form straight away
const show = ref(!!route.query.new), name = ref(''), desc = ref('')
const onEsc = (e) => e.key === 'Escape' && (show.value = false)
const sortedProjects = computed(() => [...chat.projects].sort((a, b) => chat.projPins.includes(b.id) - chat.projPins.includes(a.id)))
onMounted(() => { chat.ensureProjects(); addEventListener('keydown', onEsc) }); onUnmounted(() => removeEventListener('keydown', onEsc))
watch(() => route.query.new, v => { if (v) show.value = true })   // also when already on this page
const colors = ['#8b5cf6', '#ec4899', '#06b6d4', '#22c55e', '#f59e0b', '#ef4444']
const color = ref(colors[0])
const chatCount = id => chat.conversations.filter(c => c.projectId === id).length
const saving = ref(false)
// like ChatGPT: after creating a project you land inside it, ready to start a chat there
async function create() { saving.value = true; try { const p = await chat.createProject(name.value, desc.value, color.value); ui.toast('Project created'); show.value = false; name.value = ''; desc.value = ''; router.push('/projects/' + p.id) } catch (e) { ui.toast(e.message, 'error') } saving.value = false }
async function del(p) { if (!confirm(`Delete project "${p.name}"? Chats will be kept.`)) return; try { await chat.deleteProject(p.id); ui.toast('Project deleted') } catch (e) { ui.toast(e.message, 'error') } }
</script>
<style scoped>
.hd{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
.pr{padding:22px;cursor:pointer;position:relative;overflow:hidden;transition:.25s}
.pr:hover{transform:translateY(-4px);border-color:var(--c);box-shadow:0 14px 34px -14px var(--c)}
.bar{position:absolute;top:0;left:0;right:0;height:4px;background:var(--c)}
.ic{width:46px;height:46px;border-radius:12px;display:grid;place-items:center;font-size:22px;background:color-mix(in srgb,var(--c) 20%,transparent);margin-bottom:14px}
.pr h3{font-size:17px;margin-bottom:6px}.pr p{color:var(--muted);font-size:14px;min-height:40px}
.ft{display:flex;justify-content:space-between;align-items:center;margin-top:14px;font-size:13px;color:var(--muted)}
.ft button{padding:5px;border-radius:7px}.ft button:hover{background:var(--panel2)}
.cols{display:flex;gap:10px}.cols button{width:30px;height:30px;border-radius:50%;transition:.2s}.cols button.on{outline:3px solid #fff;outline-offset:2px;transform:scale(1.1)}
textarea.input{resize:vertical}
.empty{text-align:center;padding:60px 20px;color:var(--muted)}.empty div{font-size:48px;margin-bottom:10px}.empty h3{color:var(--text);margin-bottom:6px}
.grid-enter-active,.grid-leave-active{transition:.35s}.grid-enter-from,.grid-leave-to{opacity:0;transform:scale(.9)}
.pr{position:relative}.pmw{position:absolute;top:12px;right:12px;display:flex;align-items:center;gap:4px;z-index:2}.ppn{font-size:13px}
.pmw :deep(.pdots){opacity:1}
</style>
