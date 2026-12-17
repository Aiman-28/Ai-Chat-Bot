<template>
  <div class="aside-l">
    <div class="brand"><span class="lg"><span class="lgo"></span></span>Nyx</div>
    <h1 class="big">Your AI that helps you<br><span class="type">{{ shown }}</span><span class="caret">|</span></h1>
    <p class="lead">Chat with free AI models in one simple place. Your chats, projects and history stay on your account.</p>

    <div class="stage">
      <!-- what Nyx does (no made-up conversation) -->
      <div class="bub u b1">🆓 Free AI models, picked for you</div>
      <div class="bub a b2"><span class="dot"></span>Your chats are saved to your account</div>
      <div class="bub u b3">✏️ Edit, copy &amp; resend</div>
      <div class="bub a b4 typing"><i></i><i></i><i></i></div>
      <div class="orb"></div>
    </div>

    <div class="feats">
      <div v-for="(f, i) in feats" :key="f" class="pill" :style="{ animationDelay: 1 + i * .15 + 's' }">{{ f }}</div>
    </div>
  </div>
</template>
<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
const words = ['think deeper.', 'write faster.', 'code smarter.', 'learn anything.']
const feats = ['⚡ Multiple AI models', '📚 Library', '📁 Projects', '🔒 Passcode lock']
const shown = ref(''); let t, w = 0, i = 0, del = false
function tick() {
  const word = words[w]
  shown.value = word.slice(0, i)
  if (!del && i < word.length) i++
  else if (!del) { del = true; t = setTimeout(tick, 1400); return }
  else if (i > 0) i--
  else { del = false; w = (w + 1) % words.length }
  t = setTimeout(tick, del ? 45 : 90)
}
onMounted(tick); onUnmounted(() => clearTimeout(t))
</script>
<style scoped>
.aside-l{max-width:520px;animation:slideL .9s cubic-bezier(.2,.8,.2,1) both}
@keyframes slideL{from{opacity:0;transform:translateX(-50px)}}
.brand{display:flex;align-items:center;gap:12px;font-size:26px;font-weight:800;color:#4a4a4a;margin-bottom:34px}
.lg{width:48px;height:48px;border-radius:14px;background:#e8e8e8;display:grid;place-items:center;box-shadow:6px 6px 14px #c3c3c3,-6px -6px 14px #fff}.lgo{width:24px;height:24px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#e9dcff,#8f6cf0 70%);box-shadow:0 0 14px rgba(143,108,240,.6);animation:pulse2 3s ease-in-out infinite}@keyframes pulse2{50%{transform:scale(1.15)}}
@keyframes spinY{50%{transform:rotate(90deg)}}
.big{font-size:44px;line-height:1.15;font-weight:800;letter-spacing:-1px;color:#4a4a4a;min-height:104px}
.type{color:#8f6cf0}
.caret{color:#8f6cf0;font-weight:400;animation:blink 1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
.lead{color:#8a8a8a;font-size:15.5px;line-height:1.6;margin:16px 0 28px;max-width:440px}
.stage{position:relative;height:200px;max-width:440px}
.bub{position:absolute;padding:11px 16px;border-radius:16px;font-size:13.5px;color:#555;background:#e8e8e8;box-shadow:6px 6px 14px #c8c8c8,-6px -6px 14px #ffffff;opacity:0;animation:pop .6s cubic-bezier(.34,1.56,.64,1) forwards,bob 5s ease-in-out infinite}
.u{right:0;border-bottom-right-radius:4px}.a{left:0;border-bottom-left-radius:4px;max-width:330px}
.b1{top:0;animation-delay:.6s,1.2s}.b2{top:52px;animation-delay:1.3s,1.9s}.b3{top:116px;animation-delay:2s,2.6s;color:#8f6cf0;font-weight:600}.b4{top:160px;animation-delay:2.6s,3.2s}
@keyframes pop{from{opacity:0;transform:translateY(16px) scale(.9)}to{opacity:1;transform:none}}
@keyframes bob{50%{translate:0 -5px}}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#8f6cf0;margin-right:8px}
.typing{display:flex;gap:5px;padding:13px 16px}
.typing i{width:7px;height:7px;border-radius:50%;background:#a0a0a0;animation:td 1.2s infinite}.typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}
@keyframes td{30%{transform:translateY(-6px);background:#8f6cf0}}
.orb{position:absolute;right:30px;bottom:-10px;width:60px;height:60px;border-radius:50%;background:#e8e8e8;box-shadow:inset 6px 6px 12px #c8c8c8,inset -6px -6px 12px #fff;animation:bob 4s ease-in-out infinite}
.orb::after{content:'';position:absolute;inset:18px;border-radius:50%;background:#8f6cf0;box-shadow:0 0 16px rgba(143,108,240,.6);animation:pulse 2s infinite}
@keyframes pulse{50%{transform:scale(.7);opacity:.6}}
.feats{display:flex;flex-wrap:wrap;gap:10px;margin-top:30px}
.pill{padding:9px 14px;border-radius:30px;font-size:13px;font-weight:600;color:#666;background:#e8e8e8;box-shadow:4px 4px 10px #c8c8c8,-4px -4px 10px #fff;opacity:0;animation:pop .5s forwards}
</style>
