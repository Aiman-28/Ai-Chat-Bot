import { getBlob, putBlob } from '../lib/fileStore'
import { defineStore } from 'pinia'
import { getAvatarApi, verifyEmailTokenApi, resendVerificationApi, verifyEmailApi, uploadAvatarApi, isCurrentPassword, deleteAccountApi, registerUser, loginUser, logoutUser, getUser, updateUserProfile, saveChatPasscode, forgotPasswordApi, resetPasswordApi, setToken, setRememberToken, hasSession } from '../lib/api'
import { photoFile } from '../lib/photo'
import { pickAuth, findDeep } from '../lib/parse'

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const save = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} }
// The backend has no avatar / app-lock endpoints, so these two stay in this browser only.
const localKey = (u) => 'nyx_local_' + (u?.id ?? u?.email)
// SHA-256 hex. crypto.subtle exists only on https / localhost – on http://10.0.x.x:5173 it is undefined
// ("Cannot read properties of undefined (reading 'digest')"), so a small built-in version is used there.
async function sha(s) {
  const bytes = new TextEncoder().encode(s)
  if (globalThis.crypto?.subtle) { const b = await crypto.subtle.digest('SHA-256', bytes); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') }
  return sha256Hex(bytes)
}
function sha256Hex(msg) {
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]
  const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]
  const l = msg.length, n = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(n); b.set(msg); b[l] = 0x80
  const dv = new DataView(b.buffer); dv.setUint32(n - 4, l * 8); dv.setUint32(n - 8, Math.floor(l / 0x20000000))
  const w = new Uint32Array(64), r = (x, y) => (x >>> y) | (x << (32 - y))
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4)
    for (let i = 16; i < 64; i++) { const s0 = r(w[i-15], 7) ^ r(w[i-15], 18) ^ (w[i-15] >>> 3), s1 = r(w[i-2], 17) ^ r(w[i-2], 19) ^ (w[i-2] >>> 10); w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0 }
    let [a, bb, c, d, e, f, g, h] = H
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('')
}

// "Remember me" OFF: the login only lasts for this browser session (survives refresh, not a new tab/window).
// "Remember me" ON: you stay logged in. Runs once in main.js before the router.
// avatar from a user object: avatar_url, or avatar / avatar_path turned into <server>/storage/<path>
function avatarFrom(u) {
  if (!u || typeof u !== 'object') return null
  const v = u.avatar_url || u.profile_image_url || u.avatar || u.profile_image || u.avatar_path
  if (!v || typeof v !== 'string') return null
  if (/^(https?:|data:)/.test(v)) return v
  return null   // mock mode: avatars are always data: URLs
}

export function startupSessionCheck() {
  try {
    // `npm run dev` opens /login?fresh=1 -> always start logged out at the login page
    const url = new URL(window.location.href)
    if (url.searchParams.get('fresh') === '1') {
      setToken(null); setRememberToken(null); localStorage.removeItem('nyx_user'); sessionStorage.removeItem('nyx_alive')
      url.searchParams.delete('fresh'); window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      return
    }
    const remembered = localStorage.getItem('nyx_remember') === '1'
    const sameSession = sessionStorage.getItem('nyx_alive') === '1'
    if (!remembered && !sameSession && hasSession()) {
      setToken(null); setRememberToken(null); localStorage.removeItem('nyx_user')
    }
  } catch {}
}

export const useAuth = defineStore('auth', {
  state: () => ({ pendingVerify: null, user: hasSession() ? load('nyx_user', null) : null }),
  getters: { isLoggedIn: s => !!s.user && hasSession() },
  actions: {
    startSession(res, fallback) {
      const { token, rememberToken, user } = pickAuth(res)
      if (!token && !rememberToken) throw new Error('Login worked but the server sent no access token.')
      setToken(token); setRememberToken(rememberToken)
      const u = { id: user?.id ?? fallback.email, name: user?.name || fallback.name || fallback.email.split('@')[0], email: user?.email || fallback.email }
      this.setUser(u)
    },
    setUser(u) {
      const local = load(localKey(u), {})
      // photo = avatar_url from the API only (GET /v1/user or the upload API) – kept in memory, NOT in localStorage
      // "Remove" (no API) only hides it on this device until a new photo is uploaded
      const hidden = !!local.avatarHidden
      const avatarUrl = u.avatarUrl || this.user?.avatarUrl || null
      this.user = { ...u, avatar: (u.name || '?')[0].toUpperCase(), photo: hidden ? null : avatarUrl, avatarUrl, passcode: local.passcode || null, passLen: local.passLen || 4 }
      const { photo, avatarUrl: _a, ...stored } = this.user   // what goes to localStorage: no image, no image URL
      save('nyx_user', stored)
    },
    setLocal(patch) { const l = { ...load(localKey(this.user), {}), ...patch }; save(localKey(this.user), l); this.setUser(this.user) },

    // POST /v1/auth/register
    // POST /v1/auth/register – NO automatic login: the user must verify the email first, then log in
    async register({ name, email, password, password_confirmation }) {
      email = email.trim().toLowerCase()
      const res = await registerUser({ name: name.trim(), email, password, password_confirmation: password_confirmation ?? password })
      // keep the sign-up token only in memory (for "Resend email"), not as a login
      this.pendingVerify = { email, token: pickAuth(res).token || null }
      return { email, message: res?.message || '' }
    },
    async resendVerification(email) {
      const r = await resendVerificationApi(email || this.pendingVerify?.email, this.pendingVerify?.token)
      return r?.message || 'Verification email sent.'
    },
    async verifyEmailToken(token) { const r = await verifyEmailTokenApi(token); return r?.message || 'Your email is verified.' },
    async verifyEmail(id, hash, query) { const r = await verifyEmailApi(id, hash, query); return r?.message || 'Your email is verified.' },
    // POST /v1/auth/login
    async login({ email, password, remember }, name) {
      email = email.trim().toLowerCase()
      const res = await loginUser({ email, password, is_remember: remember })
      this.startSession(res, { email, name })
      try { localStorage.setItem('nyx_remember', remember ? '1' : '0'); localStorage.setItem('nyx_remember_pref', remember ? '1' : '0'); sessionStorage.setItem('nyx_alive', '1') } catch {}
    },
    // POST /v1/auth/logout
    async logout() {
      try { await logoutUser() } catch {}
      setToken(null); setRememberToken(null); save('nyx_user', null); sessionStorage.removeItem('nyx_unlocked'); this.user = null; photoFile.value = null; try { localStorage.removeItem('nyx_remember'); sessionStorage.removeItem('nyx_alive') } catch {}
    },
    // GET /v1/user
    // one GET /v1/user even if two screens ask within a few seconds
    loadProfile() {
      if (this._lp && Date.now() - this._lpAt < 4000) return this._lp
      this._lpAt = Date.now(); this._lp = this._loadProfile().catch(e => { this._lp = null; throw e })
      return this._lp
    },
    async _loadProfile() {
      const res = await getUser()
      const d = res?.data && typeof res.data === 'object' ? res.data : res || {}
      const u = d.user || d
      if (u?.email) this.setUser({ id: u.id ?? this.user?.id, name: u.name || this.user?.name, email: u.email, avatarUrl: avatarFrom(u) || this.user?.avatarUrl || null })
      const st = u?.settings || d.settings || u || {}
      return { user: u, defaultModel: typeof st.default_model === 'string' ? st.default_model : '' }
    },
    // PUT /v1/user/profile { name, email }
    async updateProfile({ name, email }) {
      await updateUserProfile({ name, email })
      this.setUser({ ...this.user, name, email })
    },
    // POST /v1/users/avatar (multipart, field "avatar") -> data.avatar_url
    async uploadAvatar(file) {
      const res = await uploadAvatarApi(file)
      const url = res?.data?.avatar_url || res?.avatar_url || avatarFrom(res?.data || res)
      if (!url) throw new Error('The server did not return the new image URL.')
      const fresh = /^(data:|blob:)/.test(url) ? url : url + (url.includes('?') ? '&' : '?') + 't=' + Date.now()   // show the new image even if the file name stays the same
      this.setLocal({ avatarHidden: false })
      this.setUser({ ...this.user, avatarUrl: fresh })
      return { url: fresh, message: res?.message || 'Profile image updated successfully.' }
    },
    // PUT /v1/user/profile { name, email, current_password, password, password_confirmation }
    async changePassword(current, next) {
      await updateUserProfile({ name: this.user.name, email: this.user.email, current_password: current, password: next, password_confirmation: next })
    },
    // PUT /v1/settings/passcode { passcode, passcode_confirmation } (+ local hash for the app lock screen)
    // PUT /v1/settings/passcode { passcode, passcode_confirmation, …extra fields the server asked for (e.g. current_passcode / password) }
    async setPasscode(code, extra = {}) {
      // the "current passcode" must really be the current one (checked here when this browser knows it)
      const cur = extra.current_passcode ?? extra.old_passcode
      if (code && cur != null) {
        if (String(cur) === String(code)) throw new Error('Current passcode must be your OLD passcode, not the new one.')
        const known = this.user?.passcode
        if (known && (await sha(String(cur))) !== known) throw new Error('Current passcode is wrong.')
      }
      if (code) { await saveChatPasscode({ ...extra, passcode: code, passcode_confirmation: code }); this.setLocal({ passcode: await sha(code), passLen: code.length }) }
      else this.setLocal({ passcode: null })
    },
    // DELETE account (see deleteAccountApi in lib/api.js) then clear everything on this device
    async deleteAccount(password) {
      const res = await deleteAccountApi(password)
      if (res && res.status === false) throw new Error(res.message || 'Account was not deleted.')
      try { Object.keys(localStorage).filter(k => k.startsWith('nyx_') && k !== 'nyx_theme').forEach(k => localStorage.removeItem(k)) } catch {}
      setToken(null); setRememberToken(null); sessionStorage.clear(); this.user = null; photoFile.value = null
      return res?.message || 'Account deleted successfully.'
    },
    // Remove profile image – no API for this, so it is only hidden in this browser (server image stays)
    // GET /v1/users/avatar -> picture kept in memory (photoFile) and drawn on canvas
    // photo: kept in this browser's file storage (IndexedDB, not localStorage), so a refresh needs no avatar call.
    // force = ask the server again (Settings)
    async loadAvatar(force = false) {
      if (!this.user || load(localKey(this.user), {}).avatarHidden) return
      const key = 'avatar_' + (this.user.email || this.user.id)
      const none = 'nyx_nophoto_' + (this.user.email || this.user.id)
      if (!force) {
        const cached = await getBlob(key).catch(() => null); if (cached) { photoFile.value = cached; return }
        if (localStorage.getItem(none)) return   // server said "no photo" before – don't ask on every refresh
      }
      try {
        const b = await getAvatarApi()
        if (b) { photoFile.value = b; putBlob(key, b).catch(() => {}); localStorage.removeItem(none) } else localStorage.setItem(none, '1')
      } catch (e) { console.warn('[avatar]', e.message) }
    },
    removeAvatar() { this.setLocal({ avatarHidden: true }) },
    async checkPasscode(code) { return (await sha(code)) === this.user?.passcode },
    // POST /v1/forgetpassword { email }
    async forgot(email) {
      try { localStorage.setItem('nyx_reset_email', email.trim().toLowerCase()) } catch {}   // so the email link (same browser) knows who is resetting
      const res = await forgotPasswordApi(email.trim().toLowerCase())
      if (res && (res.status === false || res.success === false)) throw new Error(res.message || 'The reset email could not be sent.')
      const token = findDeep(res, (k, v) => /^(reset_)?token$/.test(k) && typeof v === 'string' && v) || null
      return { message: res?.message || res?.data?.message || 'Password reset link sent.', token }
    },
    // POST /v1/forgetpassword/{token} { password, password_confirmation }
    async resetPassword(token, password, email) {
      // the new password must not be the old one (checked here when we know the email; the backend should check too)
      if (email && await isCurrentPassword(email.trim().toLowerCase(), password)) {
        throw new Error('This is your old password. Please choose a new password.')
      }
      // token goes in the URL (as the API expects) and also in the body, in case the backend reads it from there
      const res = await resetPasswordApi(token, { token, password, password_confirmation: password, ...(email ? { email: email.trim().toLowerCase() } : {}) })
      return res?.message || 'Password updated.'
    }
  }
})
