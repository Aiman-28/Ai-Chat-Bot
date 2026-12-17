<template>
  <div class="neu-page"><div class="split"><AuthSide class="left-col" />
    <div class="scene" :class="{ flipped: mode === 'register' }">
      <div class="card3d">
        <!-- LOGIN FACE -->
        <div class="face front">
          <div class="circle">
            <form class="form" novalidate @submit.prevent="login">
              <h1>Login</h1>
              <p class="sub">Sign in to your account</p>
              <div class="ib" :class="{ bad: lt.email && le.email }"><Icon name="user" :size="14"/><input v-model="l.email" type="email" placeholder="Email" autocomplete="email" @blur="lt.email = true" /></div>
              <p v-if="lt.email && le.email" class="ferr">{{ le.email }}</p>
              <NeuPassword v-model="l.password" placeholder="Password" :error="lt.password ? le.password : ''" @blur="lt.password = true" />
              <div class="row">
                <label class="rem"><span class="switch" :class="{ on: remember }" @click="remember = !remember"></span>Remember me</label>
                <router-link to="/forgot-password" class="forgot">Forgot password?</router-link>
              </div>
              <p v-if="notice" class="okn">{{ notice }}</p>
              <p v-if="err" class="err">{{ err }}</p>
              <button class="neu-btn" :disabled="loading"><span>{{ loading ? 'SIGNING IN…' : 'SIGN IN' }}</span></button>
                            <p class="alt">Don't have an account? <a @click="go('register')">Sign up</a></p>
            </form>
          </div>
        </div>
        <!-- SIGNUP FACE -->
        <div class="face back">
          <div class="circle">
            <form class="form tight" novalidate @submit.prevent="register">
              <h1>Sign Up</h1>
              <p class="sub">Create your account</p>
              <div class="ib" :class="{ bad: rt.name && re.name }"><Icon name="user" :size="14"/><input v-model="r.name" placeholder="Full name" autocomplete="name" @blur="rt.name = true" /></div>
              <p v-if="rt.name && re.name" class="ferr">{{ re.name }}</p>
              <div class="ib" :class="{ bad: rt.email && re.email }"><Icon name="mail" :size="14"/><input v-model="r.email" type="email" placeholder="Email" autocomplete="email" @blur="rt.email = true" /></div>
              <p v-if="rt.email && re.email" class="ferr">{{ re.email }}</p>
              <NeuPassword v-model="r.password" placeholder="Password" autocomplete="new-password" :error="rt.password ? re.password : ''" @blur="rt.password = true" />
              <NeuPassword v-model="r.confirm" placeholder="Confirm password" autocomplete="new-password" :error="rt.confirm ? re.confirm : ''" @blur="rt.confirm = true" />
              <p v-if="err" class="err">{{ err }}</p>
              <button class="neu-btn" :disabled="loading"><span>{{ loading ? 'CREATING…' : 'CREATE ACCOUNT' }}</span></button>
                            <p class="alt">Already have an account? <a @click="go('login')">Login</a></p>
            </form>
          </div>
        </div>
      </div>
    </div>
  </div></div>
</template>
<script setup>
import { ref, reactive, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import AuthSide from '../components/AuthSide.vue'
import NeuPassword from '../components/NeuPassword.vue'
import { vEmail, vName, vPassword, vLoginPassword, vConfirm } from '../lib/validate'
import { useAuth } from '../store/auth'
import { useUi } from '../store/ui'
const route = useRoute(), router = useRouter(), auth = useAuth(), ui = useUi()
const mode = computed(() => route.path === '/register' ? 'register' : 'login')
const l = reactive({ email: '', password: '' }), r = reactive({ name: '', email: '', password: '', confirm: '' })
// lt / rt = which fields were touched (errors show after leaving a field or pressing the button)
const lt = reactive({ email: false, password: false }), rt = reactive({ name: false, email: false, password: false, confirm: false })
const le = computed(() => ({ email: vEmail(l.email), password: vLoginPassword(l.password) }))
const re = computed(() => ({ name: vName(r.name), email: vEmail(r.email), password: vPassword(r.password), confirm: vConfirm(r.confirm, r.password) }))
const hasErr = (o) => Object.values(o).some(Boolean)
// "Remember me" starts the way you left it last time (logout does not reset it)
const remember = ref((() => { try { return localStorage.getItem('nyx_remember_pref') === '1' } catch { return false } })()), err = ref(''), loading = ref(false)
const notice = ref('')
function go(m) { err.value = ''; notice.value = ''; Object.keys(lt).forEach(k => (lt[k] = false)); Object.keys(rt).forEach(k => (rt[k] = false)); router.replace('/' + m) }
async function login() {
  err.value = ''; Object.keys(lt).forEach(k => (lt[k] = true))
  if (hasErr(le.value)) return
  loading.value = true
  try { await auth.login({ ...l, remember: remember.value }); ui.toast('Welcome back!'); router.push('/chat') }
  catch (e) {
    err.value = e.message
  }
  loading.value = false
}
async function register() {
  err.value = ''
  Object.keys(rt).forEach(k => (rt[k] = true))
  if (hasErr(re.value)) return
  loading.value = true
  try {
    const out = await auth.register({ name: r.name, email: r.email, password: r.password, password_confirmation: r.confirm })
    // no email link: the card flips to Login with the email filled in – log in with the same email + password to continue
    l.email = out?.email || r.email.trim().toLowerCase(); l.password = ''
    Object.assign(r, { name: '', email: '', password: '', confirm: '' })
    go('login'); notice.value = 'Account created ✓ Log in with your email and password to continue.'
  } catch (e) { err.value = e.message }
  loading.value = false
}
</script>
<style src="../assets/neu.css"></style>
<style>
/* sign-up has 4 fields: a bit tighter so it fits inside the circle */
@media(min-width:561px){.form.tight h1{font-size:32px}.form.tight .sub{margin-bottom:14px}.form.tight .ib{margin-bottom:12px}.form.tight .ferr{margin:-9px 4px 7px}.form.tight .alt{margin-top:12px}}
.okn{color:#16a34a;font-size:13px;text-align:center;margin:-4px 0 10px;font-weight:600}
</style>
