<template>
  <div class="page-wrap" v-if="project">
    <router-link to="/projects" class="back">← All projects</router-link>
    <div class="hd" :style="{ '--c': project.color }">
      <div class="ic">📁</div>
      <div style="flex:1"><h1 class="page-title">{{ project.name }} <span v-if="chat.projPins.includes(project.id)" style="font-size:18px">📌</span></h1><p class="page-sub" style="margin:0">{{ project.description || 'No description' }}</p></div>
      <ProjectMenu :p="project" :pinned="chat.projPins.includes(project.id)" class="pdm" @pin="id => ui.toast(chat.togglePinProject(id) ? 'Project pinned' : 'Project unpinned')" />
    </div>
    <!-- start a chat right here: it is created inside this project (like ChatGPT projects) -->
    <form class="pcomp" @submit.prevent="start">
      <textarea v-model="text" rows="2" :placeholder="'New chat in ' + project.name" @keydown.enter.exact.prevent="start"></textarea>
      <button class="go" :disabled="!text.trim() || starting" title="Start chat"><span v-if="starting" class="spinner"></span><template v-else>➤</template></button>
    </form>
    <!-- ChatGPT-style project tools: instructions + files used by every chat in this project -->
    <div class="ptools">
      <div class="card pt">
        <div class="pt-h"><b>📝 Instructions</b><small>How Nyx should answer in this project</small></div>
        <textarea v-model="ctx.instructions" rows="4" placeholder="e.g. Answer as a senior Laravel developer. Keep answers short and give code examples."></textarea>
        <div class="pt-f"><small>{{ savedNote }}</small><button class="btn btn-primary sm" @click="saveCtx">Save instructions</button></div>
      </div>
      <div class="card pt">
        <div class="pt-h"><b>📎 Files</b><small>Nyx reads these in every project chat</small></div>
        <div class="pfiles">
          <div v-for="(f, i) in ctx.files" :key="f.name + i" class="pf"><span>📄</span><div><b>{{ f.name }}</b><small>{{ f.text ? f.text.length.toLocaleString() + ' characters' : 'no text found' }}</small></div><button title="Remove" @click="ctx.files.splice(i, 1); saveCtx()">✕</button></div>
          <p v-if="!ctx.files.length" class="none">No files yet – add PDF, Word, Excel, PowerPoint or text files.</p>
        </div>
        <div class="pt-f"><small v-if="reading">Reading file…</small><span v-else></span><button class="btn btn-ghost sm" :disabled="reading" @click="fileIn.click()">＋ Add files</button></div>
        <input ref="fileIn" type="file" multiple hidden accept=".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.json,.js,.ts,.py,.php,.html,.css,.sql" @change="addFiles" />
      </div>
    </div>
    <h3 class="sub">Chats in this project <em>{{ chats.length }}</em></h3>
    <div class="list">
      <div v-for="c in chats" :key="c.id" class="card row" @click="open(c.id)">
        <span>💬</span><div style="flex:1"><b>{{ c.title }}</b><small>{{ c.messages.length }} messages · {{ new Date(c.updated).toLocaleString() }}</small></div>
        <button @click.stop="chat.moveToProject(c.id, null)" title="Remove from project">✕</button>
      </div>
      <div v-if="!chats.length" class="empty card">No chats in this project yet. Type above to start one – it will stay in this project.</div>
    </div>
  </div>
  <div v-else class="page-wrap"><p>Project not found. <router-link to="/projects">Go back</router-link></p></div>
</template>
<script setup>
import ProjectMenu from '../components/ProjectMenu.vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useChat } from '../store/chat'
import { useUi } from '../store/ui'
const ui = useUi(), chat = useChat(), route = useRoute(), router = useRouter()
const project = computed(() => chat.projects.find(p => p.id === route.params.id))
chat.ensureProjects()   // GET /v1/projects only when a project page is opened
const chats = computed(() => chat.sorted.filter(c => c.projectId === route.params.id))
const text = ref(''), starting = ref(false)
// project instructions + files
import { reactive, watch } from 'vue'
import { canExtract, extractText } from '../lib/extract'
const ctx = reactive({ instructions: '', files: [] }), savedNote = ref(''), reading = ref(false), fileIn = ref(null)
watch(() => route.params.id, id => { const c = chat.projectCtx(id); ctx.instructions = c.instructions || ''; ctx.files = c.files || []; savedNote.value = '' }, { immediate: true })
function saveCtx() { try { chat.saveProjectCtx(route.params.id, { instructions: ctx.instructions, files: ctx.files }); savedNote.value = 'Saved ✓ – used in every chat of this project' } catch (e) { ui.toast(e.message, 'error') } }
async function addFiles(e) {
  reading.value = true
  for (const f of e.target.files) {
    let t = null
    if (canExtract(f.name, f.type)) t = await extractText(f.name, f.type, f)
    else if (/^text\/|json|xml|csv|javascript/.test(f.type) || /\.(txt|md|csv|json|js|ts|py|php|html|css|sql)$/i.test(f.name)) t = await f.text()
    ctx.files.push({ name: f.name, text: t ? t.slice(0, 20000) : '' })
  }
  e.target.value = ''; reading.value = false; saveCtx(); ui.toast('File added to the project')
}
// POST /v1/chats with project_id, open it, then send the first message
async function start() {
  const t = text.value.trim(); if (!t || starting.value) return
  starting.value = true
  try {
    const c = await chat.createChat({ title: t.slice(0, 40), projectId: route.params.id })
    text.value = ''; router.push('/chat/' + c.id)
    chat.send(t, [], c)
  } catch (e) { ui.toast(e.message, 'error') }
  starting.value = false
}
function newChat() { chat.pendingProject = route.params.id; chat.pendingAt = Date.now(); chat.activeId = null; router.push('/chat') }
function open(id) { router.push('/chat/' + id) }
</script>
<style scoped>
.back{display:inline-block;color:var(--muted);font-size:14px;margin-bottom:18px}.back:hover{color:var(--text)}
.hd{display:flex;align-items:center;gap:18px;margin-bottom:28px;flex-wrap:wrap;padding-bottom:22px;border-bottom:1px solid var(--border)}
.ic{width:60px;height:60px;border-radius:16px;display:grid;place-items:center;font-size:28px;background:color-mix(in srgb,var(--c) 22%,transparent);border:1px solid var(--c)}
.list{display:flex;flex-direction:column;gap:10px}
.row{display:flex;align-items:center;gap:14px;padding:14px 18px;cursor:pointer;transition:.2s}
.row:hover{border-color:var(--p1);transform:translateX(4px)}
.row b{display:block;font-size:15px}.row small{color:var(--muted);font-size:12px}
.row button{padding:6px 9px;border-radius:7px;color:var(--muted)}.row button:hover{background:var(--panel2);color:#f87171}
.empty{padding:40px;text-align:center;color:var(--muted)}
.pcomp{display:flex;align-items:flex-end;gap:10px;padding:14px 14px 14px 18px;margin-bottom:26px;border-radius:20px;background:#e8e8e8;box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff}
.pcomp:focus-within{box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff,0 0 0 3px rgba(143,108,240,.2)}
.pcomp textarea{flex:1;border:none;outline:none;resize:none;background:none;font:inherit;font-size:15.5px;line-height:1.5}
.pcomp .go{width:42px;height:42px;border-radius:50%;color:#fff;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#d9c4ff,#8f6cf0 70%);flex-shrink:0}.pcomp .go:disabled{opacity:.45}
.sub{font-size:13px;text-transform:uppercase;letter-spacing:.5px;color:#8d8a99;margin-bottom:10px}.sub em{font-style:normal;margin-left:6px;padding:1px 8px;border-radius:9px;background:#dedde3;color:#666}
.pdm :deep(.pdots){opacity:1;width:40px;height:40px;font-size:22px}
.ptools{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-bottom:28px}
@media(max-width:860px){.ptools{grid-template-columns:1fr}}
.pt{padding:18px;display:flex;flex-direction:column;gap:12px}
.pt-h{display:flex;flex-direction:column;gap:2px}.pt-h b{font-size:15.5px}.pt-h small{color:var(--muted);font-size:12.5px}
.pt textarea{resize:vertical;min-height:96px;border-radius:14px;padding:12px 14px;font:inherit;font-size:14px;background:#e8e8e8;border:none;outline:none;box-shadow:inset 3px 3px 7px #cbcbce,inset -3px -3px 7px #fff}
.pt-f{display:flex;align-items:center;justify-content:space-between;gap:10px}.pt-f small{color:#16a34a;font-size:12.5px}
.btn.sm{padding:8px 14px;font-size:13.5px}
.pfiles{display:flex;flex-direction:column;gap:8px;max-height:200px;overflow:auto}
.pf{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:12px;background:#e2e1e6}.pf div{flex:1;min-width:0}.pf b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pf small{color:var(--muted);font-size:12px}
.pf button{width:28px;height:28px;border-radius:8px;color:var(--muted)}.pf button:hover{background:#d4d3da;color:#e5484d}
.none{color:var(--muted);font-size:13px;margin:4px 0}
</style>
