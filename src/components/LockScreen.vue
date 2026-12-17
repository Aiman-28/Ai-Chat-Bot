<template>
  <div class="lock">
    <div class="lc" :class="{ shake }">
      <div class="orb"></div>
      <h2>Nyx is locked</h2>
      <p>Enter your passcode to continue</p>
      <div class="dots"><span v-for="i in len" :key="i" :class="{ f: code.length >= i }"></span></div>
      <div class="pad">
        <button v-for="n in [1,2,3,4,5,6,7,8,9]" :key="n" @click="press(n)">{{ n }}</button>
        <button class="t" @click="logout">Logout</button><button @click="press(0)">0</button><button class="t" @click="code = code.slice(0, -1)">⌫</button>
      </div>
    </div>
  </div>
</template>
<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../store/auth'
const emit = defineEmits(['unlock']), auth = useAuth(), router = useRouter()
const len = auth.user.passLen || 4, code = ref(''), shake = ref(false)
function press(n) {
  if (code.value.length >= len) return
  code.value += n
  if (code.value.length === len) setTimeout(async () => {
    if (await auth.checkPasscode(code.value)) { sessionStorage.setItem('nyx_unlocked', '1'); emit('unlock') }
    else { shake.value = true; setTimeout(() => { shake.value = false; code.value = '' }, 450) }
  }, 150)
}
const key = e => { if (/^\d$/.test(e.key)) press(+e.key); if (e.key === 'Backspace') code.value = code.value.slice(0, -1) }
onMounted(() => addEventListener('keydown', key)); onUnmounted(() => removeEventListener('keydown', key))
async function logout() { await auth.logout(); router.push('/login') }
</script>
<style scoped>
.lock{position:fixed;inset:0;z-index:500;background:rgba(232,232,232,.85);backdrop-filter:blur(18px);display:grid;place-items:center;animation:f .4s}
@keyframes f{from{opacity:0}}
.lc{text-align:center;color:#4a4a4a}
.lc.shake{animation:sh .4s}@keyframes sh{25%{transform:translateX(-10px)}75%{transform:translateX(10px)}}
.orb{width:70px;height:70px;margin:0 auto 18px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#efe4ff,#8f6cf0 72%);box-shadow:0 0 40px rgba(143,108,240,.5)}
h2{font-size:24px}p{color:#929191;font-size:14px;margin:4px 0 22px}
.dots{display:flex;gap:14px;justify-content:center;margin-bottom:28px}
.dots span{width:14px;height:14px;border-radius:50%;box-shadow:inset 2px 2px 4px #c3c3c3,inset -2px -2px 4px #fff;transition:.2s}
.dots span.f{background:#8f6cf0;box-shadow:0 0 10px rgba(143,108,240,.6)}
.pad{display:grid;grid-template-columns:repeat(3,72px);gap:18px}
.pad button{width:72px;height:72px;border-radius:50%;font-size:24px;font-weight:600;color:#4a4a4a;background:#e8e8e8;box-shadow:6px 6px 12px #c6c6c6,-6px -6px 12px #fff;transition:.15s}
.pad button:active{box-shadow:inset 4px 4px 8px #c6c6c6,inset -4px -4px 8px #fff;color:#8f6cf0}
.pad .t{font-size:13px;box-shadow:none;background:none;color:#929191}
</style>
