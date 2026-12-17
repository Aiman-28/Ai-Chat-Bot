<template>
  <div class="page-wrap">
    <h1 class="page-title">Settings</h1>
    <p class="page-sub">Manage your profile, security and default model.</p>
    <div class="tabs">
      <button v-for="t in tabs" :key="t" :class="{ on: tab === t }" @click="tab = t; t === 'Models' && chat.ensureModels()">{{ t }}</button>
    </div>
    <transition name="page" mode="out-in">
      <!-- PROFILE -->
      <form v-if="tab === 'Profile'" key="p" class="sec" @submit.prevent="saveProfile">
        <div class="avrow">
          <label class="av" :class="{ up: uploading }" title="Change photo">
            <PhotoView v-if="photoFile" :file="photoFile" :src="profile.photo"><span>{{ (profile.name || '?')[0].toUpperCase() }}</span></PhotoView><span v-else>{{ (profile.name || '?')[0].toUpperCase() }}</span>
            <div class="cam"><span v-if="uploading" class="spinner"></span><template v-else>📷</template></div>
            <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" hidden :disabled="uploading" @change="pickPhoto" />
          </label>
          <div>
            <b>{{ profile.name }}</b><small>{{ profile.email }}</small>
            <div class="pb"><label class="mini">{{ uploading ? 'Uploading…' : 'Upload photo' }}<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" hidden :disabled="uploading" @change="pickPhoto" /></label>
              <button v-if="photoFile && !uploading" type="button" class="mini red" @click="removePhoto">Remove</button></div>
            <small class="hint">JPG, PNG or WEBP · max 2 MB</small>
            <p v-if="photoErr" class="err">{{ photoErr }}</p>
          </div>
        </div>
        <label class="label">Full name</label><input v-model="profile.name" class="input" required />
        <label class="label mt">Email</label><input v-model="profile.email" type="email" class="input" required />
        <button class="btn btn-primary mt2" :disabled="busy === 'profile'">{{ busy === 'profile' ? 'Saving…' : 'Save profile' }}</button>
      </form>

      <!-- SECURITY -->
      <div v-else-if="tab === 'Security'" key="s" class="stack">
        <form class="sec" @submit.prevent="changePw">
          <h3>🔑 Change password</h3>
          <p class="d">Update your password regularly to keep your account safe.</p>
          <label class="label">Current password</label><PwInput v-model="pw.current" autocomplete="current-password" />
          <label class="label mt">New password</label><PwInput v-model="pw.next" autocomplete="new-password" />
          <div class="strength"><div :style="{ width: strength * 25 + '%', background: ['transparent','#ef4444','#f59e0b','#3b82f6','#22c55e'][strength] }"></div></div>
          <label class="label mt">Confirm new password</label><PwInput v-model="pw.confirm" autocomplete="new-password" />
          <p v-if="pwErr" class="err">{{ pwErr }}</p>
          <button class="btn btn-primary mt2" :disabled="busy === 'pw'">{{ busy === 'pw' ? 'Saving…' : 'Update password' }}</button>
        </form>

        <form class="sec" @submit.prevent="savePasscode">
          <h3>🔒 Passcode lock</h3>
          <p class="d">This passcode is saved on the server and opens your locked chats. It also locks Nyx on this device every time it is opened.</p>
          <div class="st" :class="auth.user?.passcode ? 'on' : 'off'">{{ auth.user?.passcode ? '● Passcode is ON' : '○ Passcode is OFF' }}</div>
          <label class="label">{{ auth.user?.passcode ? 'New passcode' : 'Passcode' }}</label>
          <PwInput v-model="pc.code" digits placeholder="••••" />
          <label class="label mt">Confirm passcode</label>
          <PwInput v-model="pc.confirm" digits placeholder="••••" />
          <!-- fields the server asked for in its 422 answer (e.g. current passcode or account password) -->
          <template v-for="f in pcNeed" :key="f">
            <label class="label mt">{{ fieldLabel(f) }}</label>
            <PwInput v-model="pcExtra[f]" :digits="/passcode|pin|code/.test(f)" :placeholder="/passcode|pin|code/.test(f) ? '••••' : 'Your password'" />
          </template>
          <p v-if="pcErr" class="err">{{ pcErr }}</p>
          <div class="btns mt2"><button class="btn btn-primary">{{ auth.user?.passcode ? 'Change passcode' : 'Turn on passcode' }}</button>
            <button v-if="auth.user?.passcode" type="button" class="btn btn-danger" @click="removePasscode">Turn off</button></div>
        </form>
      </div>

      <!-- APPEARANCE: themes (saved in this browser, no API) -->
      <div v-else-if="tab === 'Appearance'" key="a" class="sec">
        <h3>Theme</h3>
        <p class="d">Choose how Nyx looks. It changes right away and is remembered on this device.</p>
        <div class="themes">
          <button v-for="t in THEMES" :key="t.k" type="button" class="th" :class="[t.k, { on: theme === t.k }]" @click="theme = t.k">
            <span class="sw"><i></i><i></i><i></i></span>
            <b>{{ t.i }} {{ t.l }}</b><small>{{ t.d }}</small>
            <em v-if="theme === t.k">✓</em>
          </button>
        </div>
      </div>

      <!-- MODELS -->
      <div v-else-if="tab === 'Models'" key="m" class="sec">
        <h3>Default AI model</h3>
        <p class="d">New chats will start with this model.</p>
        <input v-model="mq" class="input" placeholder="Search models..." style="margin-bottom:16px" />
        <div class="mods">
          <button v-for="m in models" :key="m.id" :class="{ on: chat.settings.defaultModel === m.id }" @click="setDefault(m.id)">
            <div><b>{{ m.name }}</b><small>{{ m.provider }} · Free</small></div><span v-if="chat.settings.defaultModel === m.id">✓</span>
          </button>
        </div>
      </div>

      <!-- DATA -->
      <div v-else key="d" class="stack">
        <div class="sec">
          <h3>Data</h3>
          <p class="d">Delete all your chats from the server. This cannot be undone.</p>
          <button class="btn btn-danger" @click="clearAll">{{ busy === 'data' ? 'Deleting…' : 'Delete all chats' }}</button>
        </div>
        <form class="sec danger" @submit.prevent="deleteAccount">
          <h3>⚠️ Delete account</h3>
          <p class="d">Your account, chats and projects are deleted from the server and you are logged out. This cannot be undone.</p>
          <label class="label">Your password</label>
          <PwInput v-model="del.password" autocomplete="current-password" />
          <p v-if="delErr" class="err">{{ delErr }}</p>
          <button class="btn btn-danger mt2" :disabled="busy === 'acc' || !del.password">{{ busy === 'acc' ? 'Deleting…' : 'Delete my account' }}</button>
        </form>
      </div>
    </transition>
  </div>
</template>
<script setup>
import { theme, THEMES } from '../lib/theme'
import PhotoView from '../components/PhotoView.vue'
import { photoFile } from '../lib/photo'
import { onMounted, ref, reactive, computed } from 'vue'
import { useRouter } from 'vue-router'
import PwInput from '../components/PwInput.vue'
import { useChat } from '../store/chat'
import { useAuth } from '../store/auth'
import { useUi } from '../store/ui'
const router = useRouter(), chat = useChat(), auth = useAuth(), ui = useUi()
const tabs = ['Profile', 'Security', 'Appearance', 'Models', 'Data'], tab = ref('Profile')
const profile = reactive({ name: auth.user?.name, email: auth.user?.email, photo: auth.user?.avatarUrl || auth.user?.photo || null })
// opening Settings = one call: GET /v1/user (fresh name, email and photo from the server)
onMounted(async () => {
  try { await auth.loadProfile(); if (!busy.value) Object.assign(profile, { name: auth.user?.name, email: auth.user?.email, photo: auth.user?.photo || null }) } catch {}
})
const pw = reactive({ current: '', next: '', confirm: '' }), pwErr = ref('')
const pc = reactive({ code: '', confirm: '' }), pcErr = ref('')
const mq = ref('')
const models = computed(() => chat.models.filter(m => (m.name + ' ' + m.provider).toLowerCase().includes(mq.value.toLowerCase())))
const strength = computed(() => { const p = pw.next; let s = 0; if (p.length >= 8) s++; if (/[A-Z]/.test(p)) s++; if (/\d/.test(p)) s++; if (/[^A-Za-z0-9]/.test(p)) s++; return p ? Math.max(s, 1) : 0 })
function removePhoto() { auth.removeAvatar(); profile.photo = null; photoFile.value = null; photoErr.value = ''; ui.toast('Profile image removed') }
// Profile image -> POST /v1/users/avatar (multipart, field "avatar"), shows data.avatar_url
const uploading = ref(false), photoErr = ref('')
async function pickPhoto(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return
  photoErr.value = ''
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name)) return (photoErr.value = 'Please choose a JPG, PNG or WEBP image')
  if (f.size > 2 * 1024 * 1024) return (photoErr.value = 'The image must be 2 MB or smaller')
  const before = profile.photo
  const beforeFile = photoFile.value
  photoFile.value = f                              // instant preview on a canvas (no blob: row in Network)
  uploading.value = true
  try { const r = await auth.uploadAvatar(f); profile.photo = r.url; ui.toast(r.message) }   // server URL kept; the canvas keeps showing the file, so it is not downloaded again
  catch (err) { profile.photo = before; photoFile.value = beforeFile; photoErr.value = err.message }
  uploading.value = false
}
const busy = ref('')
async function run(key, fn) { busy.value = key; try { await fn() } catch (e) { ui.toast(e.message, 'error') } busy.value = '' }
function saveProfile() { return run('profile', async () => { await auth.updateProfile({ ...profile }); ui.toast('Profile updated') }) }
async function changePw() {
  pwErr.value = ''
  if (pw.next.length < 8) return (pwErr.value = 'New password must be at least 8 characters')
  if (pw.next !== pw.confirm) return (pwErr.value = 'Passwords do not match')
  if (pw.next === pw.current) return (pwErr.value = 'New password must be different from your current password')
  busy.value = 'pw'
  try { await auth.changePassword(pw.current, pw.next); Object.assign(pw, { current: '', next: '', confirm: '' }); ui.toast('Password updated') } catch (e) { pwErr.value = e.message }
  busy.value = ''
}
async function savePasscode() {
  pcErr.value = ''
  if (pc.code.length < 4) return (pcErr.value = 'Passcode must be 4–6 digits')
  if (pc.code !== pc.confirm) return (pcErr.value = 'Passcodes do not match')
  busy.value = 'pc'
  try {
    await auth.setPasscode(pc.code, { ...pcExtra })
    sessionStorage.setItem('nyx_unlocked', '1'); Object.assign(pc, { code: '', confirm: '' }); pcNeed.value = []; for (const k in pcExtra) delete pcExtra[k]
    ui.toast('Passcode saved')
  } catch (e) {
    // 422: show every message from the server, and ask for any field it wants that we did not send
    const errs = e.errors || {}
    pcErr.value = Object.values(errs).flat().join(' ') || e.message
    const sent = ['passcode', 'passcode_confirmation']
    const missing = Object.keys(errs).filter(k => !sent.includes(k) && !/_confirmation$/.test(k))
    if (missing.length) pcNeed.value = [...new Set([...pcNeed.value, ...missing])]
  }
  busy.value = ''
}
const pcNeed = ref([]), pcExtra = reactive({})
const fieldLabel = (f) => ({ current_passcode: 'Current passcode', old_passcode: 'Current passcode', password: 'Your account password', current_password: 'Your account password' })[f] || f.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
async function removePasscode() { if (confirm('Turn off the app lock on this device?')) { await auth.setPasscode(null); ui.toast('App lock turned off') } }
function setDefault(id) { return run('model', async () => { await chat.saveDefaultModel(id); ui.toast('Default model updated') }) }
const del = reactive({ password: '' }), delErr = ref('')
async function deleteAccount() {
  if (!confirm('Delete your Nyx account for ever? This cannot be undone.')) return
  delErr.value = ''; busy.value = 'acc'
  try { const msg = await auth.deleteAccount(del.password); chat.reset(); ui.toast(msg); router.push('/register') }
  catch (e) { delErr.value = e.message }
  busy.value = ''
}
function clearAll() { if (confirm('Delete ALL your chats from the server?')) run('data', async () => { ui.toast(await chat.deleteAllChats()) }) }
</script>
<style scoped>
.tabs{display:flex;gap:6px;margin-bottom:24px;padding:6px;border-radius:14px;width:fit-content;flex-wrap:wrap;background:#e8e8e8;box-shadow:inset 4px 4px 9px #cbcbcb,inset -4px -4px 9px #fff}
.tabs button{padding:9px 18px;border-radius:10px;font-size:14px;font-weight:600;color:var(--muted);transition:.25s}
.tabs button.on{background:#e8e8e8;color:#7c5ce0;box-shadow:4px 4px 9px #c9c9c9,-4px -4px 9px #fff}
.stack{display:flex;flex-direction:column;gap:22px}
.sec{padding:28px;max-width:640px;border-radius:20px;background:#e8e8e8;box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff}
.sec h3{margin-bottom:6px}.d{color:var(--muted);font-size:14px;margin-bottom:20px}
.mt{margin-top:14px}.mt2{margin-top:22px}
.avrow{display:flex;align-items:center;gap:18px;margin-bottom:26px}
.av{position:relative;width:84px;height:84px;border-radius:50%;background:var(--grad);display:grid;place-items:center;font-size:32px;font-weight:800;color:#fff;cursor:pointer;overflow:hidden;flex-shrink:0;box-shadow:6px 6px 14px #c6c6c6,-6px -6px 14px #fff}
.av img,.av canvas{width:100%;height:100%;object-fit:cover}
.cam{position:absolute;inset:0;background:rgba(0,0,0,.45);display:grid;place-items:center;font-size:22px;opacity:0;transition:.25s}.av:hover .cam{opacity:1}
.avrow b{display:block;font-size:18px}.avrow small{color:var(--muted)}
.pb{display:flex;gap:8px;margin-top:10px}
.mini{font-size:13px;font-weight:600;padding:6px 12px;border-radius:8px;cursor:pointer;color:#7c5ce0;background:#e8e8e8;box-shadow:3px 3px 7px #c9c9c9,-3px -3px 7px #fff}.mini.red{color:#e0384b}
:deep(.input),.input{background:#e8e8e8;border:none;box-shadow:inset 4px 4px 8px #cbcbcb,inset -4px -4px 8px #fff}
:deep(.input:focus),.input:focus{box-shadow:inset 4px 4px 8px #cbcbcb,inset -4px -4px 8px #fff,0 0 0 3px rgba(143,108,240,.2)}
:deep(.code),.code{letter-spacing:10px;font-size:20px;font-weight:700;max-width:220px}
.strength{height:4px;border-radius:4px;background:#d6d6d6;margin-top:8px;overflow:hidden}.strength div{height:100%;transition:.3s}
.err{color:#e0384b;font-size:13.5px;margin-top:10px}
.st{margin:-6px 0 16px;font-size:13px;font-weight:600}.st.on{color:#22a06b}.st.off{color:#a0a0a0}
.btns{display:flex;gap:10px}
.mods{max-height:420px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:4px}
.mods button{display:flex;justify-content:space-between;align-items:center;text-align:left;padding:12px 14px;border-radius:12px;transition:.2s}
.mods button:hover{color:#7c5ce0}.mods button.on{box-shadow:inset 3px 3px 7px #c9c9c9,inset -3px -3px 7px #fff}
.mods b{display:block;font-size:14px}.mods small{color:var(--muted);font-size:12px}.mods span{color:#8f6cf0;font-weight:800}
.danger{box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff,inset 0 0 0 1.5px rgba(224,56,75,.25)}
.danger h3{color:#c62f3d}
.av.up img{filter:brightness(.7)}.av.up .cam{opacity:1}
.hint{display:block;color:var(--muted);font-size:12px;margin-top:6px}
.avrow .err{margin-top:6px}
.themes{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px;margin-top:14px}
.th{position:relative;text-align:left;padding:12px;border-radius:16px;background:#e8e8e8;box-shadow:5px 5px 12px #c9c9c9,-5px -5px 12px #fff;border:2px solid transparent;display:flex;flex-direction:column;gap:4px;transition:.2s}
.th:hover{transform:translateY(-2px)}.th.on{border-color:#8b5cf6}
.th b{font-size:14px;margin-top:6px}.th small{font-size:12px;color:#8a8794}
.th em{position:absolute;top:10px;right:12px;font-style:normal;color:#fff;background:#8b5cf6;border-radius:50%;width:22px;height:22px;display:grid;place-items:center;font-size:12px}
.sw{display:flex;height:58px;border-radius:10px;overflow:hidden;gap:0}.sw i{flex:1}
.th.light .sw i:nth-child(1){background:#e8e8e8}.th.light .sw i:nth-child(2){background:#f4f4f6}.th.light .sw i:nth-child(3){background:#8b5cf6}
.th.dark .sw i:nth-child(1){background:#1d1b22}.th.dark .sw i:nth-child(2){background:#2c2933}.th.dark .sw i:nth-child(3){background:#8b5cf6}
.th.dim .sw i:nth-child(1){background:#2a2830}.th.dim .sw i:nth-child(2){background:#36333d}.th.dim .sw i:nth-child(3){background:#7c5ad9}
.th.system .sw i:nth-child(1){background:#e8e8e8}.th.system .sw i:nth-child(2){background:#1d1b22}.th.system .sw i:nth-child(3){background:#8b5cf6}
/* swatches must show real colours in dark mode too */
:global(html[data-theme="dark"]) .sw,:global(html[data-theme="dim"]) .sw{filter:invert(1) hue-rotate(180deg)}
</style>
