<template>
  <div class="maps">
    <div class="wrap">
      <h1 class="tt">Maps</h1>

      <div class="ask" :class="{ focus }">
        <textarea v-model="q" rows="2" placeholder="Ask Nyx what's nearby" @focus="focus = true" @blur="focus = false" @keydown.enter.exact.prevent="ask()"></textarea>
        <div class="bar">
          <button class="ic" title="Categories" @click="showCats = !showCats"><Icon name="plus" :size="20"/></button>
          <div class="rt">
            <button class="think" :class="{ on: think }" @click="think = !think"><Icon name="bulb" :size="17"/>Think</button>
            <button class="ic" title="Voice" :class="{ live: listening }" @click="mic"><Icon name="mic" :size="19"/></button>
            <button class="go" :disabled="!q.trim()" @click="ask()"><Icon name="send" :size="19"/></button>
          </div>
        </div>
        <transition name="drop"><div v-if="showCats" class="catmenu">
          <button v-for="c in cats" :key="c.k" @click="ask('Best ' + c.l.toLowerCase() + ' near me'); showCats = false">{{ c.e }} {{ c.l }} near me</button>
        </div></transition>
      </div>

      <transition name="fade">
        <div v-if="!located && !dismissed" class="share">
          <div><b>Get better place recommendations on Nyx</b>
            <p>Share your location to ask Nyx about what's around you, like place recommendations, news, and weather.</p></div>
          <div class="sb"><button class="pill" :disabled="locating" @click="locate">{{ locating ? 'Locating…' : 'Share location' }}</button><button class="txt" @click="dismissed = true">Not now</button></div>
        </div>
      </transition>

      <div class="chips">
        <button v-for="c in cats" :key="c.k" :class="{ on: cat === c.k }" @click="loadCat(c.k)">{{ c.e }} {{ c.l }}</button>
      </div>

      <div class="mapbox">
        <div ref="mapEl" class="map"></div>
        <button class="me" title="My location" @click="locate"><Icon name="locate" :size="18"/></button>
        <div v-if="loading" class="loader"><span class="spinner"></span> Finding places…</div>
      </div>

      <div v-if="places.length" class="list">
        <button v-for="p in places" :key="p.id" class="place" :class="{ sel: sel === p.id }" @click="focusPlace(p)">
          <span class="pe">{{ catOf.e }}</span>
          <div><b>{{ p.name }}</b><small>{{ p.addr || catOf.l }} · {{ p.dist }}</small></div>
          <span class="askp" @click.stop="ask('Tell me about ' + p.name + ' near ' + where)">Ask</span>
        </button>
      </div>
    </div>
  </div>
</template>
<script setup>
import { secureOnly } from '../lib/copy'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
// leaflet is loaded only when the Maps page opens (not on every page load)
let L = null
import Icon from '../components/Icon.vue'
import { useChat } from '../store/chat'
import { useUi } from '../store/ui'
const chat = useChat(), ui = useUi(), router = useRouter()
const q = ref(''), focus = ref(false), think = ref(false), listening = ref(false), showCats = ref(false)
const located = ref(false), locating = ref(false), dismissed = ref(false), loading = ref(false)
const mapEl = ref(null), places = ref([]), sel = ref(null)
const cats = [
  { k: 'restaurant', l: 'Restaurants', e: '🍽️', tag: 'amenity=restaurant' },
  { k: 'cafe', l: 'Cafes', e: '☕', tag: 'amenity=cafe' },
  { k: 'hospital', l: 'Hospitals', e: '🏥', tag: 'amenity=hospital' },
  { k: 'atm', l: 'ATMs', e: '🏧', tag: 'amenity=atm' },
  { k: 'fuel', l: 'Petrol pumps', e: '⛽', tag: 'amenity=fuel' },
  { k: 'park', l: 'Parks', e: '🌳', tag: 'leisure=park' }
]
const cat = ref('restaurant')
const catOf = computed(() => cats.find(c => c.k === cat.value))
let map, layer, center = [31.5204, 74.3587] // Lahore default
const where = ref('Lahore')

onMounted(async () => {
  L = (await import('leaflet')).default; await import('leaflet/dist/leaflet.css')
  if (!mapEl.value) return
  map = L.map(mapEl.value, { zoomControl: false, attributionControl: true }).setView(center, 13)
  L.control.zoom({ position: 'bottomright' }).addTo(map)
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap &copy; CARTO'
  }).addTo(map)
  layer = L.layerGroup().addTo(map)
  loadCat('restaurant')
})
onUnmounted(() => map?.remove())

function locate() {
  if (!window.isSecureContext) return ui.toast(secureOnly('Your location'), 'error')
  if (!navigator.geolocation) return ui.toast('Location not supported', 'error')
  locating.value = true
  navigator.geolocation.getCurrentPosition(p => {
    center = [p.coords.latitude, p.coords.longitude]; located.value = true; locating.value = false; where.value = 'my location'
    map.flyTo(center, 15, { duration: 1.2 })
    L.circleMarker(center, { radius: 9, color: '#fff', weight: 3, fillColor: '#8f6cf0', fillOpacity: 1 }).addTo(map).bindTooltip('You are here')
    loadCat(cat.value)
  }, () => { locating.value = false; ui.toast('Location permission denied', 'error') }, { enableHighAccuracy: true, timeout: 10000 })
}

function km(a, b) {
  const R = 6371, d = x => x * Math.PI / 180, dl = d(b[0] - a[0]), dn = d(b[1] - a[1])
  const h = Math.sin(dl / 2) ** 2 + Math.cos(d(a[0])) * Math.cos(d(b[0])) * Math.sin(dn / 2) ** 2
  const k = 2 * R * Math.asin(Math.sqrt(h)); return k < 1 ? Math.round(k * 1000) + ' m' : k.toFixed(1) + ' km'
}

// MOCK places around the map centre (same answer shape as Overpass: { elements: [{ id, lat, lon, tags }] })
const MOCK_NAMES = ['Aylanto', 'Green Leaf', 'Blue Door', 'Royal', 'City', 'Sunrise', 'Al-Noor', 'Corner', 'Lahori', 'Garden', 'Crescent', 'Liberty', 'Gulberg', 'Mall Road', 'Model Town']
function mockPlaces(c, lat, lon) {
  let s = [...c.k].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17) >>> 0
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  const label = c.l.replace(/s$/, '')
  return { elements: MOCK_NAMES.slice(0, 12).map((n, i) => ({ id: c.k + i, lat: lat + (rnd() - 0.5) * 0.04, lon: lon + (rnd() - 0.5) * 0.04, tags: { name: `${n} ${label}`, 'addr:street': `${MOCK_NAMES[(i + 5) % MOCK_NAMES.length]} Road`, 'addr:city': 'Lahore' } })) }
}

async function loadCat(k) {
  cat.value = k; loading.value = true; sel.value = null
  const c = cats.find(x => x.k === k), [lat, lon] = center
  try {
    const data = mockPlaces(c, lat, lon)   // MOCK: no Overpass API call
    await new Promise(r => setTimeout(r, 400))
    places.value = data.elements.map(e => {
      const pos = [e.lat ?? e.center.lat, e.lon ?? e.center.lon]
      const t = e.tags; return { id: e.id, name: t.name, pos, addr: [t['addr:street'], t['addr:city']].filter(Boolean).join(', '), dist: km(center, pos), raw: km(center, pos) }
    }).sort((a, b) => parseFloat(a.dist) * (a.dist.includes('km') ? 1000 : 1) - parseFloat(b.dist) * (b.dist.includes('km') ? 1000 : 1)).slice(0, 25)
    drawMarkers()
    if (!places.value.length) ui.toast('No ' + c.l.toLowerCase() + ' found nearby')
  } catch { ui.toast('Could not load places right now', 'error') }
  loading.value = false
}

function drawMarkers() {
  layer.clearLayers()
  places.value.forEach(p => {
    const icon = L.divIcon({ className: '', html: `<div class="nyx-pin"><span>${catOf.value.e}</span>${p.name.length > 18 ? p.name.slice(0, 17) + '…' : p.name}</div>`, iconSize: null })
    L.marker(p.pos, { icon }).addTo(layer).on('click', () => focusPlace(p))
  })
  if (places.value.length) map.fitBounds(L.latLngBounds(places.value.map(p => p.pos).concat([center])), { padding: [40, 40], maxZoom: 15 })
}
function focusPlace(p) { sel.value = p.id; map.flyTo(p.pos, 17, { duration: .8 }) }

async function ask(t) {
  const text = (t ?? q.value).trim(); if (!text) return
  let c; try { c = await chat.createChat({ title: text.slice(0, 40) }) } catch (e) { return ui.toast(e.message, 'error') }
  router.push('/chat/' + c.id)
  const ctx = located.value ? ` (location: ${center[0].toFixed(4)}, ${center[1].toFixed(4)})` : ' (area: Lahore)'
  chat.send((think.value ? '[Thinking] ' : '') + '[Maps] ' + text + ctx, [], c)
  q.value = ''
}
function mic() {
  if (!window.isSecureContext) return ui.toast(secureOnly('The microphone'), 'error')
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SR) return ui.toast('Voice input is not supported in this browser', 'error')
  const r = new SR(); listening.value = true
  r.onresult = e => (q.value += e.results[0][0].transcript); r.onend = () => (listening.value = false); r.start()
}
</script>
<style scoped>
.maps{height:100%;overflow-y:auto}
.wrap{max-width:1000px;margin:0 auto;padding:34px 32px 40px}
.tt{font-size:30px;font-weight:600;letter-spacing:-.5px;margin-bottom:24px;animation:up .5s both}
@keyframes up{from{opacity:0;transform:translateY(14px)}}
.ask{position:relative;background:#e8e8e8;border-radius:24px;padding:18px 18px 12px;box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff;transition:.3s;animation:up .5s .08s both;z-index:5}
.ask.focus{box-shadow:8px 8px 18px #cacaca,-8px -8px 18px #fff,0 0 0 3px rgba(143,108,240,.2)}
.ask textarea{width:100%;border:none;outline:none;resize:none;background:none;font-size:16px;font-family:inherit;color:#222}
.ask textarea::placeholder{color:#9d9aa6}
.bar{display:flex;justify-content:space-between;align-items:center;margin-top:6px}
.rt{display:flex;align-items:center;gap:8px}
.ic{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;color:#333;transition:.2s}.ic:hover{background:#dcdcdf}
.ic.live{color:#8f6cf0;animation:pg 1s infinite}@keyframes pg{50%{background:#efe6ff}}
.think{display:flex;align-items:center;gap:7px;height:38px;padding:0 13px;border-radius:20px;color:#777;font-size:15px;transition:.2s}
.think:hover{background:#dcdcdf}.think.on{background:#efe6ff;color:#8f6cf0}
.go{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 35% 30%,#d9c4ff,#8f6cf0 70%);box-shadow:0 6px 14px -4px rgba(143,108,240,.6);transition:.2s}
.go:disabled{opacity:.45;box-shadow:none}.go:not(:disabled):hover{transform:scale(1.07)}
.catmenu{position:absolute;left:12px;top:calc(100% - 6px);background:#efefef;border-radius:14px;padding:6px;box-shadow:0 18px 40px -12px rgba(60,40,110,.3);min-width:240px}
.catmenu button{display:block;width:100%;text-align:left;padding:9px 12px;border-radius:9px;font-size:14px}.catmenu button:hover{background:#e2deec}
.drop-enter-active,.drop-leave-active{transition:.2s}.drop-enter-from,.drop-leave-to{opacity:0;transform:translateY(-6px)}
.share{display:flex;justify-content:space-between;align-items:center;gap:24px;margin-top:34px;padding:24px 30px;border-radius:22px;background:#e8e8e8;box-shadow:inset 4px 4px 10px #cdcdcd,inset -4px -4px 10px #fff;animation:up .5s .15s both}
.share b{font-size:16px}.share p{color:#8d8a99;font-size:15px;line-height:1.55;margin-top:4px;max-width:560px}
.sb{display:flex;align-items:center;gap:16px;flex-shrink:0}
.pill{padding:9px 16px;border-radius:20px;font-size:15px;font-weight:500;background:#e8e8e8;box-shadow:4px 4px 9px #c9c9c9,-4px -4px 9px #fff;transition:.2s}.pill:hover{color:#8f6cf0}
.txt{color:#8d8a99;font-size:15px}.txt:hover{color:#222}
.fade-leave-active{transition:.3s}.fade-leave-to{opacity:0;transform:scale(.98)}
.chips{display:flex;gap:10px;flex-wrap:wrap;margin:30px 0 16px;animation:up .5s .2s both}
.chips button{padding:8px 14px;border-radius:20px;font-size:14px;font-weight:500;background:#e8e8e8;box-shadow:4px 4px 9px #c9c9c9,-4px -4px 9px #fff;transition:.2s}
.chips button.on{color:#7c5ce0;box-shadow:inset 3px 3px 7px #c9c9c9,inset -3px -3px 7px #fff}
.mapbox{position:relative;border-radius:24px;overflow:hidden;box-shadow:8px 8px 20px #c8c8c8,-8px -8px 20px #fff;animation:up .6s .25s both}
.map{height:min(560px,62vh);width:100%;background:#ddd}
.me{position:absolute;right:12px;top:12px;z-index:500;width:40px;height:40px;border-radius:12px;background:#fff;display:grid;place-items:center;color:#8f6cf0;box-shadow:0 4px 12px rgba(0,0,0,.15)}
.loader{position:absolute;left:50%;top:14px;transform:translateX(-50%);z-index:500;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:20px;background:#fff;font-size:13px;box-shadow:0 4px 14px rgba(0,0,0,.15)}
.loader .spinner{border-color:rgba(143,108,240,.25);border-top-color:#8f6cf0;width:14px;height:14px}
.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-top:22px}
.place{display:flex;align-items:center;gap:12px;text-align:left;padding:12px 14px;border-radius:16px;background:#e8e8e8;box-shadow:5px 5px 12px #cacaca,-5px -5px 12px #fff;transition:.2s}
.place:hover{transform:translateY(-2px)}.place.sel{box-shadow:inset 3px 3px 8px #c9c9c9,inset -3px -3px 8px #fff}
.pe{font-size:22px}.place div{flex:1;min-width:0}.place b{display:block;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.place small{color:#8d8a99;font-size:12.5px}
.askp{font-size:12.5px;font-weight:600;color:#8f6cf0;padding:5px 10px;border-radius:14px;background:#efe6ff}
:global(.nyx-pin){display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:5px 10px 5px 6px;border-radius:20px;background:#fff;font:600 12px Inter,sans-serif;color:#222;box-shadow:0 3px 10px rgba(0,0,0,.2);transform:translate(-50%,-50%);transition:.2s}
:global(.nyx-pin span){width:20px;height:20px;border-radius:50%;background:#efe6ff;display:grid;place-items:center;font-size:11px}
:global(.nyx-pin:hover){background:#8f6cf0;color:#fff;transform:translate(-50%,-50%) scale(1.08);z-index:999}
@media(max-width:860px){.wrap{padding:66px 16px 30px}.share{flex-direction:column;align-items:flex-start;padding:20px}}
</style>
