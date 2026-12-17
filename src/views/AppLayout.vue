<template>
  <div class="sky">
    <div class="shell">
      <button class="burger" @click="open = true"><Icon name="sidebar"/></button>
      <div class="overlay" v-if="open" @click="open = false"></div>
      <aside :class="{ open, mini }">
        <div class="brand">
          <a class="logo" title="Home" @click="newChat"><span class="lg"><span class="lgo"></span></span><b>Nyx</b></a>
          <button class="ib" @click="mini = !mini; open = false"><Icon name="sidebar" :size="20"/></button>
        </div>
        <button class="new" :disabled="creating" @click="newChat"><span v-if="creating" class="spinner"></span><Icon v-else name="plus"/> New chat</button>
        <div class="search"><Icon name="search" :size="16"/><input v-model="q" placeholder="Search" ref="sr" /><span class="kbd"><Icon name="cmd" :size="13"/></span></div>
        <!-- Static sidebar: a click on a name opens that page only.
             The › arrow opens that item's small menu (one menu at a time, closes on outside click). -->
        <div class="scroll">
        <nav v-click-out="() => (hov = null)">
          <div class="expw">
            <router-link to="/explore/maps" class="exp" @click="hov = null; open = false"><Icon name="grid"/>Explore</router-link>
            <button class="arr" :class="{ on: hov === 'exp' }" title="More" @click.stop="toggle('exp')">›</button>
            <transition name="fly"><div v-if="hov === 'exp'" class="fly">
              <router-link to="/explore/maps" @click="hov = null; open = false"><Icon name="pin"/>Maps</router-link>
            </div></transition>
          </div>
          <div class="expw">
            <router-link to="/library" class="exp" @click="hov = null; open = false"><Icon name="library"/>Library</router-link>
            <button class="arr" :class="{ on: hov === 'lib' }" title="More" @click.stop="toggle('lib')">›</button>
            <transition name="fly"><div v-if="hov === 'lib'" class="fly wide">
              <router-link v-for="t in libTabs" :key="t.k" :to="{ path: '/library', query: { tab: t.k } }" @click="hov = null; open = false"><Icon :name="t.i"/>{{ t.l }}<em>{{ libCount(t.k) }}</em></router-link>
            </div></transition>
          </div>
          <div class="expw">
            <router-link to="/projects" class="exp" @click="hov = null; open = false"><Icon name="folder"/>Projects</router-link>
            <button class="arr" :class="{ on: hov === 'proj' }" title="More" @click.stop="chat.ensureProjects(); toggle('proj')">›</button>
            <transition name="fly"><div v-if="hov === 'proj'" class="fly wide">
              <router-link v-for="p in chat.projects.slice(0, 6)" :key="p.id" :to="'/projects/' + p.id" @click="hov = null; open = false"><span class="pd" :style="{ background: p.color }"></span><span class="ell">{{ p.name }}</span></router-link>
              <p v-if="!chat.projects.length" class="fe">No projects yet</p>
              <div class="fsep"></div>
              <router-link :to="{ path: '/projects', query: { new: 1 } }" @click="hov = null; open = false"><Icon name="plus"/>New project</router-link>
              <router-link to="/projects" @click="hov = null; open = false"><Icon name="grid"/>All projects</router-link>
            </div></transition>
          </div>
          <div class="expw">
            <router-link to="/history" class="exp" @click="hov = null; open = false"><Icon name="history"/>History</router-link>
            <button class="arr" :class="{ on: hov === 'hist' }" title="More" @click.stop="toggle('hist')">›</button>
            <transition name="fly"><div v-if="hov === 'hist'" class="fly wide">
              <a v-for="c in chat.listed.slice(0, 7)" :key="c.id" @click="openChat(c.id); hov = null"><Icon name="history" :size="16"/><span class="ell">{{ c.title }}</span></a>
              <p v-if="!chat.conversations.length" class="fe">No chats yet</p>
              <div class="fsep"></div>
              <router-link to="/history" @click="hov = null; open = false"><Icon name="grid" :size="16"/>All history</router-link>
            </div></transition>
          </div>
        </nav>
        <div class="hist" v-show="histOpen">
          <!-- ChatGPT-style sections: Pinned · Projects (with their chats) · Recents -->
          <template v-if="pinnedChats.length">
            <button class="sh" @click="sec.pin = !sec.pin">Pinned <span class="chev" :class="{ shut: !sec.pin }">⌄</span></button>
            <div v-show="sec.pin"><ChatRow v-for="c in pinnedChats" :key="c.id" :c="c" pinned :active="isAct(c)" @open="openChat" @moved="onMoved" /></div>
          </template>

          <template v-if="chat.projects.length">
          <button class="sh" @click="sec.proj = !sec.proj; chat.ensureProjects()">Projects <span class="chev" :class="{ shut: !sec.proj }">⌄</span></button>
          <div v-show="sec.proj">
            <div v-for="p in shownProjects" :key="p.id">
              <div class="prow" :class="{ act: (chat.active ? chat.active.projectId === p.id : chat.pendingProject === p.id) || ($route.params.id === p.id && $route.path.startsWith('/projects')) }" @click="openProject(p.id)">
                <!-- folder icon in the project's colour (opens when the project is open) -->
                <svg class="fold" width="20" height="20" viewBox="0 0 24 24" fill="none" :stroke="p.color || '#8b5cf6'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path v-if="!openProj[p.id]" d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" :fill="(p.color || '#8b5cf6') + '22'"/>
                  <path v-else d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" :fill="(p.color || '#8b5cf6') + '22'"/>
                </svg><span class="tt">{{ p.name }}</span>
                <span class="cnt" v-if="projChats(p.id).length">{{ projChats(p.id).length }}</span>
                <span v-if="projPins.includes(p.id)" class="ppin">📌</span>
                <ProjectMenu :p="p" :pinned="projPins.includes(p.id)" @pin="pinProject" />
                <!-- ChatGPT: pencil = new chat in this project -->
                <button class="pnew" data-tip="New chat in project" @click.stop="newInProject(p.id)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.38 3.62a1 1 0 0 1 3 3L7.37 18.63a2 2 0 0 1-.86.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.86z"/></svg></button>
              </div>
              <div v-if="openProj[p.id]" class="pchats">
                <ChatRow v-for="c in projChats(p.id)" :key="c.id" :c="c" :pinned="isPinned(c.id)" :active="isAct(c)" @open="openChat" @moved="onMoved" />
                <p v-if="!projChats(p.id).length" class="none sm">No chats in this project yet</p>
              </div>
            </div>
            <button v-if="chat.projects.length > 5" class="more" @click="allProj = !allProj">{{ allProj ? 'Show less' : 'Show more' }}</button>
          </div>
          </template>

          <button class="sh" @click="sec.rec = !sec.rec">Recents <span class="chev" :class="{ shut: !sec.rec }">⌄</span></button>
          <div v-show="sec.rec">
            <!-- chats outside projects, by day: Today / Yesterday / Previous 7 days / Older -->
            <template v-for="g in recentGroups" :key="g.label">
              <p class="dayh">{{ g.label }}</p>
              <ChatRow v-for="c in g.items" :key="c.id" :c="c" :active="isAct(c)" @open="openChat" @moved="onMoved" />
            </template>
          </div>
          <p v-if="!filtered.length" class="none">No conversations yet</p>
        </div>
        </div>
        <div class="usr">
          <div class="av" @click="$router.push('/settings'); open=false"><PhotoView v-if="photoFile" :file="photoFile" :src="auth.user?.photo">{{ auth.user?.avatar }}</PhotoView><template v-else>{{ auth.user?.avatar }}</template></div>
          <div class="ui" @click="$router.push('/settings'); open=false"><b>{{ auth.user?.name }}</b><small>{{ auth.user?.email }}</small></div>
          <button class="ib" title="Log out" @click="logout"><Icon name="logout" :size="19"/></button>
        </div>
      </aside>
      <main>
        <button v-if="mini" class="ib expand" @click="mini = false"><Icon name="sidebar" :size="20"/></button>
        <router-view v-slot="{ Component }"><transition name="page" mode="out-in"><component :is="Component" :key="pageKey" /></transition></router-view>
      </main>
    </div>
    <LockScreen v-if="locked" @unlock="locked = false" />
  </div>
</template>
<script setup>
import PhotoView from '../components/PhotoView.vue'
import { photoFile } from '../lib/photo'
import { putBlob, delBlob } from '../lib/fileStore'
import { onMounted as _om } from 'vue'
_om(() => { if (!photoFile.value && !locked.value) auth.loadAvatar() })
// new / removed photo -> update the stored copy
watch(photoFile, b => { const k = auth.user && 'avatar_' + (auth.user.email || auth.user.id); if (!k) return; if (b) { putBlob(k, b).catch(() => {}); localStorage.removeItem('nyx_nophoto_' + (auth.user.email || auth.user.id)) } else delBlob(k).catch(() => {}) })   // GET /v1/users/avatar
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { defineAsyncComponent } from 'vue'
const LockScreen = defineAsyncComponent(() => import('../components/LockScreen.vue'))   // loaded only when the app is locked
import ChatRow from '../components/ChatRow.vue'
import ProjectMenu from '../components/ProjectMenu.vue'
import { useChat } from '../store/chat'
import { useLibrary } from '../store/library'
import { useAuth } from '../store/auth'
import { useUi } from '../store/ui'
const chat = useChat(), auth = useAuth(), router = useRouter(), ui = useUi()
const hov = ref(null), expOpen = ref(false), open = ref(false), mini = ref(false), histOpen = ref(true), q = ref(''), editing = ref(null), et = ref(''), sr = ref(null)
const locked = ref(!!auth.user?.passcode && sessionStorage.getItem('nyx_unlocked') !== '1')
// All /chat/* URLs share ONE Chat page (it watches the id itself). Re-creating it on every id change
// used to leave a stale page on screen during the animation, so messages typed there were never sent.
const pageKey = computed(() => router.currentRoute.value.path.startsWith('/chat') ? 'chat' : router.currentRoute.value.path)
const imgBroken = ref(false)
watch(() => auth.user?.photo, () => (imgBroken.value = false))
const toggle = (k) => (hov.value = hov.value === k ? null : k)
// Library menu: files / images you attached in chats
// Library menu (counts from the Library store)
const lib = useLibrary()
const libTabs = [{ k: 'all', l: 'All files', i: 'grid' }, { k: 'images', l: 'Images', i: 'images' }]
const libCount = k => k === 'all' ? lib.live.filter(i => i.kind !== 'folder').length : lib.live.filter(i => i.kind === 'image').length
const vClickOut = { mounted(el, b) { el._h = e => !el.contains(e.target) && b.value(); document.addEventListener('click', el._h) }, unmounted(el) { document.removeEventListener('click', el._h) } }
const vFocus = { mounted: el => el.focus() }
const filtered = computed(() => chat.listed.filter(c => c.title.toLowerCase().includes(q.value.toLowerCase())))
const groups = computed(() => {
  const day = 864e5, now = new Date(); now.setHours(0, 0, 0, 0); const t = now.getTime()
  // chats inside a project go to "Recent" (projects), all other chats are grouped by date
  const g = [{ label: 'Recent', proj: true, items: [] }, { label: 'Today', items: [] }, { label: 'Yesterday', items: [] }, { label: '7 days', items: [] }, { label: 'Older', items: [] }]
  filtered.value.forEach(c => { if (c.projectId && chat.projects.some(p => p.id === c.projectId)) return g[0].items.push(c); g[c.updated >= t ? 1 : c.updated >= t - day ? 2 : c.updated >= t - 7 * day ? 3 : 4].items.push(c) })
  return g
})
// sidebar sections
const sec = ref({ pin: true, proj: true, rec: true }), openProj = ref({}), allProj = ref(false)
const isPinned = id => chat.pins.includes(id)
const isAct = c => c.id === chat.activeId && router.currentRoute.value.path.startsWith('/chat')
const pinnedChats = computed(() => filtered.value.filter(c => isPinned(c.id)))
const inProject = c => !!c.projectId && (!chat.projects.length || chat.projects.some(p => p.id === c.projectId))   // project chats never show under Today, even before the project list is loaded
const recentChats = computed(() => filtered.value.filter(c => !isPinned(c.id) && !inProject(c)))
// "new chat in project" is only for the chat started from a project button:
// any other move (Home, New chat, logo, opening another chat or page) makes the next chat a normal one
watch(() => router.currentRoute.value.fullPath, () => { if (chat.pendingProject && Date.now() - (chat.pendingAt || 0) > 1500) chat.pendingProject = null })
// project chats need their project folders: load projects once if we have such chats but no project list yet
watch(() => chat.conversations.some(c => c.projectId) && !chat.projects.length, need => { if (need) chat.ensureProjects() }, { immediate: true })
const recentGroups = computed(() => {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t = d0.getTime(), day = 864e5
  const g = [{ label: 'Today', items: [] }, { label: 'Yesterday', items: [] }, { label: 'Previous 7 days', items: [] }, { label: 'Older', items: [] }]
  for (const c of recentChats.value) { const u = c.updated || 0; g[u >= t ? 0 : u >= t - day ? 1 : u >= t - 7 * day ? 2 : 3].items.push(c) }
  return g.filter(x => x.items.length)
})
const projChats = pid => filtered.value.filter(c => c.projectId === pid && !isPinned(c.id))
const sortedProjects = computed(() => [...chat.projects].sort((a, b) => projPins.value.includes(b.id) - projPins.value.includes(a.id)))
const shownProjects = computed(() => allProj.value ? sortedProjects.value : sortedProjects.value.slice(0, 5))
const onMoved = pid => { if (pid) openProj.value = { ...openProj.value, [pid]: true } }
// click a project (ChatGPT style): 1st click = open the folder + a new chat in that project, 2nd click = close the folder
function openProject(pid) {
  // already showing a new chat of this project -> 2nd click closes the folder (ChatGPT)
  if (openProj.value[pid] && !chat.activeId && chat.pendingProject === pid && router.currentRoute.value.path === '/chat') { openProj.value = { ...openProj.value, [pid]: false }; return }
  newInProject(pid)
}
// pinned projects come first (kept in this browser)
const projPins = computed(() => chat.projPins)
function pinProject(id) { ui.toast(chat.togglePinProject(id) ? 'Project pinned' : 'Project unpinned') }
function newInProject(pid) {
  openProj.value = { ...openProj.value, [pid]: true }
  chat.activeId = null; chat.pendingProject = pid; chat.pendingAt = Date.now(); router.push('/chat'); open.value = false
  ui.toast('New chat in ' + (chat.projects.find(p => p.id === pid)?.name || 'project'))
}
const toggleProj = id => (openProj.value = { ...openProj.value, [id]: !openProj.value[id] })
// the project of the open chat is shown open
watch(() => chat.active?.projectId, pid => { if (pid) openProj.value = { ...openProj.value, [pid]: true } }, { immediate: true })
const key = e => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); sr.value?.focus() } }
onMounted(() => { addEventListener('keydown', key); lib.load(false); boot() })
// app lock: nothing loads behind the passcode screen; data loads only after unlocking
watch(locked, v => { if (!v) { boot(); if (!photoFile.value) auth.loadAvatar() } })
// chat list: loaded on pages that show chats (chat, history, projects); other pages use the saved copy
const needsChats = p => /^\/(chat|history|projects)/.test(p)
watch(() => router.currentRoute.value.path, p => { if (chat.ready && needsChats(p)) chat.ensureChats() })
async function boot() {
  if (locked.value) return
  // GET /v1/user only when we don't know the user yet (fresh login); Settings refreshes it
  if (!auth.user?.name || !auth.user?.email) { try { const p = await auth.loadProfile(); if (p.defaultModel) chat.settings.defaultModel = p.defaultModel } catch {} }
  else if (auth.user.defaultModel) chat.settings.defaultModel = auth.user.defaultModel
  if (!chat.ready) chat.init()
}; onUnmounted(() => removeEventListener('keydown', key))
// "New chat" just opens an empty chat screen with the chat bar.
// The chat itself is made on the server (POST /v1/chats) when you send the first message,
// so no empty "New chat" entries pile up in the sidebar.
const creating = ref(false)
function newChat() {
  open.value = false
  chat.activeId = null; chat.pendingProject = null
  router.push('/chat')
}
function openChat(id) { router.push('/chat/' + id); open.value = false }
function saveT(id) { if (et.value.trim()) chat.renameChat(id, et.value.trim()); editing.value = null }
async function del(id) { if (!confirm('Delete this conversation?')) return; try { await chat.deleteChat(id); ui.toast('Chat deleted'); if (router.currentRoute.value.params.id === id) router.push('/chat') } catch (e) { ui.toast(e.message, 'error') } }
async function logout() { await auth.logout(); chat.reset(); router.push('/login') }
</script>
<style scoped>
.sky{position:fixed;inset:0;padding:0;overflow:clip;background:linear-gradient(160deg,#d9cfee 0%,#cdbfe6 35%,#e6dcef 70%,#d4c6e8 100%)}
.shell{position:relative;z-index:1;height:100%;display:flex;gap:14px;background:#e1e1e3;border-radius:0;padding:14px;box-shadow:0 30px 80px -30px rgba(90,60,150,.35);animation:rise .7s cubic-bezier(.2,.8,.2,1) both}
@keyframes rise{from{opacity:0;transform:translateY(30px) scale(.98)}}
aside{width:265px;flex-shrink:0;display:flex;flex-direction:column;padding:10px 10px 0;transition:all .35s cubic-bezier(.4,0,.2,1)}
aside.mini{width:0;padding:0;opacity:0;overflow:hidden;margin-right:-14px}
.brand{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}
.logo{display:flex;align-items:center;gap:11px;font-size:23px}.logo b{font-weight:600;letter-spacing:-.5px}
.lg{width:38px;height:38px;border-radius:12px;background:#e8e8e8;display:grid;place-items:center;box-shadow:5px 5px 10px #c6c6c6,-5px -5px 10px #fff}.lgo{width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#e9dcff,#8f6cf0 70%);box-shadow:0 0 12px rgba(143,108,240,.6)}
.ib{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;color:#555;transition:.2s}.ib:hover{background:#d7d7da;color:#000}
.new{height:48px;border-radius:11px;background:#0e0e10;color:#fff;font-size:15px;font-weight:500;display:flex;align-items:center;justify-content:center;gap:9px;transition:.25s}
.new:hover{transform:translateY(-1px);box-shadow:0 10px 22px -8px rgba(0,0,0,.5)}
.search{display:flex;align-items:center;gap:9px;margin-top:12px;height:46px;padding:0 12px;background:#e8e8e8;border:none;box-shadow:inset 4px 4px 8px #cdcdd0,inset -4px -4px 8px #f8f8f8;border-radius:11px;color:#999}
.search input{flex:1;border:none;outline:none;font-size:15px;background:none;min-width:0}
.kbd{width:22px;height:22px;border-radius:6px;background:#efe8ff;color:#9b7ae8;display:grid;place-items:center}
nav{display:flex;flex-direction:column;gap:2px;margin:20px 0 10px;padding-bottom:14px;border-bottom:1px solid #d8d8dc}
nav a{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;color:#141218;font-size:15px;font-weight:500;cursor:pointer;transition:.2s}
nav a:hover{background:#d9d9dc}
nav a.router-link-exact-active:not(.exp):not(.files){background:#e8e8e8;box-shadow:3px 3px 8px #cbcbce,-3px -3px 8px #f5f5f5}
.hist{flex:1;overflow-y:auto;margin:0 -4px;padding:0 4px}
.gl{font-size:12px;color:#9a97a5;margin:14px 0 6px}
/* chat list: fixed padding, nothing moves on hover (like ChatGPT) – only the background changes */
.it{display:flex;align-items:center;gap:6px;height:38px;padding:0 10px;margin:1px 0;font-size:14.5px;cursor:pointer;border-radius:10px;position:relative;transition:background-color .15s}
.it:hover{background:#dcdce0}
.it.act{background:#d2d2d7}
.tt{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#222}
.ed{flex:1;min-width:0;border:1px solid var(--p1);border-radius:6px;padding:3px 6px;font-size:14px;outline:none}
.acts{position:absolute;right:6px;top:50%;transform:translateY(-50%);display:flex;gap:2px;padding-left:18px;opacity:0;pointer-events:none;transition:opacity .15s;background:linear-gradient(90deg,transparent,#dcdce0 14px)}
.it.act .acts{background:linear-gradient(90deg,transparent,#d2d2d7 14px)}
.it:hover .acts{opacity:1;pointer-events:auto}
.acts button{width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:#666}.acts button:hover{background:#c9c9cf;color:#000}
.none{color:#999;font-size:13px;padding:10px 0}
.usr{display:flex;align-items:center;gap:10px;margin:10px 0 0;padding:10px;background:#e8e8e8;border-radius:14px;box-shadow:5px 5px 12px #cbcbce,-5px -5px 12px #f7f7f7}
.av{width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#c9a8ff,#8f6cf0);color:#fff;display:grid;place-items:center;font-weight:700;cursor:pointer;flex-shrink:0;overflow:hidden}.av img{width:100%;height:100%;object-fit:cover}
.ui{flex:1;min-width:0;cursor:pointer;display:flex;flex-direction:column}
.ui b{font-size:14px;font-weight:600}.ui small{font-size:12.5px;color:#999;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
main{flex:1;min-width:0;background:#e8e8e8;border-radius:20px;position:relative;overflow:clip;box-shadow:8px 8px 20px #c9c9cc,-8px -8px 20px #f7f7f7}
.expand{position:absolute;top:22px;left:16px;z-index:20}
.li-enter-active,.li-leave-active{transition:.3s}.li-enter-from,.li-leave-to{opacity:0;transform:translateX(-14px)}
.burger{display:none}.overlay{display:none}
@media(max-width:860px){.sky{padding:0}.shell{border-radius:0;padding:0;gap:0}main{border-radius:0}
 aside{position:fixed;z-index:80;left:0;top:0;bottom:0;background:#e1e1e3;padding:16px 14px 14px;transform:translateX(-105%);transition:.3s}aside.open{transform:none}aside.mini{width:265px;opacity:1;margin:0}
 .burger{display:grid;place-items:center;position:fixed;top:16px;left:12px;z-index:60;width:38px;height:38px;border-radius:10px;background:#e8e8e8;border:1px solid #d5d5d8}
 .overlay{display:block;position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:70}.expand{display:none}}
.expw{position:relative}
nav .exp.router-link-active{background:#e8e8e8;color:#7c5ce0;box-shadow:3px 3px 8px #cbcbce,-3px -3px 8px #f5f5f5}
.exp.on{background:#dfdfe3}.arr{margin-left:auto;color:#999;font-size:18px;line-height:1}
.fly{position:absolute;left:calc(100% + 6px);top:-6px;width:200px;padding:6px;border-radius:14px;background:#efefef;z-index:90;box-shadow:0 18px 40px -12px rgba(60,40,110,.3),0 0 0 1px rgba(0,0,0,.04)}
.fly::before{content:'';position:absolute;left:-10px;top:0;bottom:0;width:12px}
.fly a{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;font-size:15px;color:#141218}
.fly a:hover,.fly a.router-link-active{background:#e2deec;color:#7c5ce0}
.fly.wide{width:250px}
.fly em{margin-left:auto;font-style:normal;font-size:12px;color:#999}
.fly .pd{width:10px;height:10px;border-radius:3px;flex-shrink:0;margin:0 3px}
.fly .ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fly a{cursor:pointer}
.fe{color:#999;font-size:13px;padding:8px 12px}
.fsep{height:1px;background:#dcdce0;margin:4px 8px}
.fly-enter-active,.fly-leave-active{transition:.2s}.fly-enter-from,.fly-leave-to{opacity:0;transform:translateX(-6px)}
@media(max-width:860px){.fly{position:static;width:auto;margin:2px 0 4px 30px;box-shadow:none;background:none}}
.lki{color:#8f6cf0;flex-shrink:0;margin-right:4px}
.expw{display:flex;align-items:center}
.expw .exp{flex:1}
button.arr{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;color:#999;font-size:19px;line-height:1;margin-left:2px;transition:.2s;flex-shrink:0}
button.arr:hover{background:#dfdfe3;color:#333}
button.arr.on{color:#7c5ce0;transform:rotate(90deg);background:#e8e8e8;box-shadow:inset 2px 2px 5px #cbcbce,inset -2px -2px 5px #fff}
.logo{cursor:pointer;color:inherit;transition:.2s}.logo:hover .lg{box-shadow:inset 3px 3px 6px #c6c6c6,inset -3px -3px 6px #fff}.logo:hover b{color:#7c5ce0}
.glp{text-transform:none;letter-spacing:0;font-weight:500;color:#aaa}
.pdot{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:8px;vertical-align:middle}
.scroll{flex:1;min-height:0;overflow-y:auto;margin:0 -8px;padding:0 8px 10px;scrollbar-width:thin;scrollbar-color:#c4c4cc transparent}
.scroll::-webkit-scrollbar{width:6px}.scroll::-webkit-scrollbar-thumb{background:#c4c4cc;border-radius:6px}
.scroll .hist{flex:none;overflow:visible;margin:0;padding:0}
.sh{display:flex;align-items:center;gap:6px;width:100%;padding:16px 14px 8px;font-size:14px;font-weight:500;color:#8a8794;text-align:left}
.sh:hover{color:#3d3a46}
.chev{font-size:15px;transition:transform .2s;line-height:1;margin-top:-4px}.chev.shut{transform:rotate(-90deg);margin-top:0}
.prow{display:flex;align-items:center;gap:12px;height:42px;padding:0 8px 0 14px;margin:2px 0;border-radius:12px;font-size:15px;color:#1d1b22;cursor:pointer;transition:background-color .15s}
.prow:hover,.prow.act{background:#d9d9de}
.prow .tt{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fold{flex-shrink:0}
.cnt{font-size:12px;color:#8a8794;min-width:18px;text-align:right}
.ppin{font-size:11px}
.prow .pd{width:8px;height:8px;border-radius:2px;flex-shrink:0}
.prow .go{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;font-size:18px;color:#777;opacity:0}
.prow:hover .go{opacity:1}.prow .go:hover{background:#c8c8cf;color:#000}
.newp{color:#3d3a46}
.pchats{padding-left:22px;position:relative}
.pchats::before{content:'';position:absolute;left:24px;top:4px;bottom:4px;width:1px;background:#cfcdd6}
.more{display:block;padding:10px 14px;font-size:14.5px;color:#6b6876;border-radius:12px;width:100%;text-align:left}.more:hover{background:#d9d9de}
.none.sm{padding:6px 14px;font-size:13px}
.pnew{position:relative;width:28px;height:28px;border-radius:8px;display:grid;place-items:center;color:#555;opacity:0;flex-shrink:0;transition:.15s}
.prow:hover .pnew{opacity:1}.pnew:hover{background:#c8c8cf;color:#000}
.prow:hover .cnt{display:none}
.pnew[data-tip]:hover::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 8px);right:0;background:#2b2833;color:#fff;font-size:13px;font-weight:600;padding:6px 11px;border-radius:9px;white-space:nowrap;pointer-events:none;z-index:50}
@media (hover:none){.pnew{opacity:1}}
.dayh{padding:12px 14px 4px;font-size:12.5px;font-weight:600;color:#a09dab;margin:0}
</style>
