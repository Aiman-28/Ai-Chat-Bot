<template>
  <!-- After sign-up: "check your email".  From the email link (/email/verify/{id}/{hash}): verifies, then go to login. -->
  <div class="neu-page"><div class="scene"><div class="circle">
    <div v-if="mode === 'link'" class="form">
      <div class="okic" :class="{ bad: state === 'error', wait: state === 'loading' }"><span v-if="state === 'loading'" class="spinner"></span><template v-else>{{ state === 'ok' ? '✓' : '!' }}</template></div>
      <h1 style="font-size:26px">{{ state === 'loading' ? 'Verifying…' : state === 'ok' ? 'Email verified' : 'Link not valid' }}</h1>
      <p class="sub">{{ msg }}</p>
      <router-link v-if="state !== 'loading'" to="/login" class="neu-btn linkbtn"><span>GO TO LOGIN</span></router-link>
    </div>
    <div v-else class="form">
      <div class="okic">✉</div>
      <h1 style="font-size:26px">Verify your email</h1>
      <p class="sub" v-if="notice">{{ notice }}</p>
      <p class="sub">We sent a verification link to <b>{{ email }}</b>. Open it, then log in.</p>
      <p v-if="err" class="err">{{ err }}</p>
      <p v-if="sentMsg" class="okm">{{ sentMsg }}</p>
      <button class="neu-btn" :disabled="sending || cooldown > 0" @click="resend"><span>{{ sending ? 'SENDING…' : cooldown > 0 ? 'RESEND IN ' + cooldown + 's' : 'RESEND EMAIL' }}</span></button>
      <p class="alt">Already verified? <router-link to="/login">Log in</router-link></p>
    </div>
  </div></div></div>
</template>
<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../store/auth'
const route = useRoute(), auth = useAuth()
const mode = route.params.id || route.query.token ? 'link' : 'sent'   // link: /email/verify/{id}/{hash} or /verify-email?token=…
const email = ref(route.query.email || auth.pendingVerify?.email || ''), notice = ref(route.query.notice || '')
const state = ref('loading'), msg = ref(''), err = ref(''), sentMsg = ref(''), sending = ref(false), cooldown = ref(0)
let t
async function resend() {
  err.value = ''; sentMsg.value = ''; sending.value = true
  try { sentMsg.value = await auth.resendVerification(email.value); cooldown.value = 60; t = setInterval(() => { if (--cooldown.value <= 0) clearInterval(t) }, 1000) }
  catch (e) { err.value = e.message }
  sending.value = false
}
onMounted(async () => {
  if (mode !== 'link') return
  try { msg.value = (route.query.token && !route.params.id ? await auth.verifyEmailToken(route.query.token) : await auth.verifyEmail(route.params.id, route.params.hash, location.search)) + ' You can log in now.'; state.value = 'ok' }
  catch (e) { msg.value = e.message; state.value = 'error' }
})
onUnmounted(() => clearInterval(t))
</script>
<style src="../assets/neu.css"></style>
<style scoped>
.okic{width:60px;height:60px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;font-size:26px;color:#fff;background:linear-gradient(135deg,#b893ff,#8f6cf0)}
.okic.bad{background:linear-gradient(135deg,#f17a86,#d23445)}.okic.wait{background:#e8e8e8;box-shadow:inset 3px 3px 7px #c9c9c9,inset -3px -3px 7px #fff}
.okic .spinner{border-color:rgba(143,108,240,.25);border-top-color:#8f6cf0}
.sub b{color:#4a4a4a}
.okm{color:#22a06b;font-size:12px;margin:-4px 0 10px}
.linkbtn{line-height:42px;text-decoration:none}
</style>
