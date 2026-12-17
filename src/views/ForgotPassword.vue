<template>
  <!-- One page for "forgot password" AND "reset password":
       step 1 = email -> send link, step 2 = new password + confirm (opened from the email link too) -->
  <div class="neu-page"><div class="scene"><div class="circle">
    <transition name="step" mode="out-in">
      <form v-if="step === 1" key="1" class="form" novalidate @submit.prevent="sendLink">
        <h1 style="font-size:30px">Forgot?</h1>
        <p class="sub">We'll email you a reset link</p>
        <div class="ib" :class="{ bad: touched.email && eErr }"><Icon name="mail" :size="14"/><input v-model="email" type="email" placeholder="Email" autocomplete="email" @blur="touched.email = true" /></div>
        <p v-if="touched.email && eErr" class="ferr">{{ eErr }}</p>
        <p v-if="err" class="err">{{ err }}</p>
        <button class="neu-btn" :disabled="loading"><span>{{ loading ? 'SENDING…' : 'SEND LINK' }}</span></button>
        <p class="alt">Remembered it? <router-link to="/login">Login</router-link></p>
      </form>

      <form v-else-if="step === 2" key="2" class="form" novalidate @submit.prevent="reset">
        <h1 style="font-size:28px">New password</h1>
        <p class="sub">Choose a new password for your account</p>
        <NeuPassword v-model="pw" placeholder="New password" autocomplete="new-password" :error="touched.pw ? pErr : ''" @blur="touched.pw = true" />
        <div class="strength"><div :style="{ width: str * 25 + '%', background: ['transparent', '#ef4444', '#f59e0b', '#3b82f6', '#22c55e'][str] }"></div></div>
        <NeuPassword v-model="pw2" placeholder="Confirm password" autocomplete="new-password" :error="touched.pw2 ? cErr : ''" @blur="touched.pw2 = true" />
        <p v-if="err" class="err">{{ err }}</p>
        <button class="neu-btn" :disabled="loading"><span>{{ loading ? 'SAVING…' : 'RESET PASSWORD' }}</span></button>
        <p class="alt"><a @click="back">← Use another email</a></p>
      </form>

      <!-- after "Send link": the reset form opens from the link in your email -->
      <div v-else-if="step === 'sent'" key="sent" class="form">
        <div class="okic">✉</div>
        <h1 style="font-size:26px">Check your email</h1>
        <p class="sub">{{ sentMsg }}</p>
        <p class="sub">Click the link in the email to set your new password.</p>
        <p class="alt"><a @click="back">← Use another email</a> · <a @click="sendLink">Resend</a></p>
      </div>

      <div v-else key="3" class="form">
        <div class="okic">✓</div>
        <h1 style="font-size:28px">Password changed</h1>
        <p class="sub">You can now log in with your new password.</p>
        <router-link to="/login" class="neu-btn linkbtn"><span>GO TO LOGIN</span></router-link>
      </div>
    </transition>
  </div></div></div>
</template>
<script setup>
import { ref, reactive, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import NeuPassword from '../components/NeuPassword.vue'
import { useAuth } from '../store/auth'
import { useUi } from '../store/ui'
import { vEmail, vPassword, vConfirm, strength } from '../lib/validate'
const auth = useAuth(), route = useRoute(), router = useRouter(), ui = useUi()

// token can come from the email link: /verify-email?token=…, /reset-password/{token} or ?token=
const linkToken = route.params.token || route.query.token || ''
const fromLink = ref(!!linkToken)
const step = ref(linkToken ? 2 : 1)
const email = ref(route.query.email || (() => { try { return localStorage.getItem('nyx_reset_email') || '' } catch { return '' } })()), token = ref(linkToken), pw = ref(''), pw2 = ref('')
const err = ref(''), loading = ref(false), sentMsg = ref('')
const touched = reactive({ email: false, token: false, pw: false, pw2: false })
const eErr = computed(() => vEmail(email.value))
const pErr = computed(() => vPassword(pw.value))
const cErr = computed(() => vConfirm(pw2.value, pw.value))
const str = computed(() => strength(pw.value))

// a pasted full link "...?token=abc" -> "abc"
const cleanToken = (t) => { t = t.trim(); const m = t.match(/[?&]token=([^&\s]+)/) || t.match(/\/(?:verify-email|reset-password|forgetpassword)\/([^/?\s]+)/); return m ? decodeURIComponent(m[1]) : t }

// step 1: POST /v1/forgetpassword { email }
async function sendLink() {
  touched.email = true; err.value = ''
  if (eErr.value) return
  loading.value = true
  try {
    const r = await auth.forgot(email.value)
    sentMsg.value = 'We sent a reset link to ' + email.value.trim()
    // if the API gives the token back, go straight to the new-password step; otherwise wait for the email link
    if (r.token) { token.value = r.token; fromLink.value = true; step.value = 2 }
    else step.value = 'sent'
  } catch (e) { err.value = e.message }
  loading.value = false
}
// step 2: POST /v1/forgetpassword/{token} { password, password_confirmation }
async function reset() {
  Object.assign(touched, { pw: true, pw2: true }); err.value = ''
  const t = cleanToken(token.value)
  if (pErr.value || cErr.value) return
  if (!t) return (err.value = 'This reset link is not valid. Please request a new one.')
  loading.value = true
  try {
    const m = await auth.resetPassword(t, pw.value, email.value)
    try { localStorage.removeItem('nyx_reset_email') } catch {}
    ui.toast(m || 'Password changed')
    if (email.value) { try { await auth.login({ email: email.value, password: pw.value, remember: false }); return router.push('/chat') } catch {} }
    step.value = 3
  } catch (e) { err.value = e.message }
  loading.value = false
}
function back() { step.value = 1; fromLink.value = false; token.value = ''; err.value = ''; router.replace('/forgot-password') }
</script>
<style src="../assets/neu.css"></style>
<style scoped>
.strength{height:4px;border-radius:4px;background:#d6d6d6;margin:-8px 2px 14px;overflow:hidden}.strength div{height:100%;transition:.3s}
.okic{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;font-size:30px;color:#fff;background:linear-gradient(135deg,#b893ff,#8f6cf0);animation:pop .5s cubic-bezier(.34,1.56,.64,1)}
@keyframes pop{from{transform:scale(0)}}
.linkbtn{line-height:42px;text-decoration:none}
.step-enter-active,.step-leave-active{transition:.3s}.step-enter-from{opacity:0;transform:translateX(30px)}.step-leave-to{opacity:0;transform:translateX(-30px)}
</style>
