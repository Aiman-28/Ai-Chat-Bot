// =====================================================================================
//  Nyx MOCK SERVER – no backend, no network.
//  Everything the Laravel API used to do is faked here, in this browser:
//  data is kept in localStorage under "mockdb_nyx" (not "nyx_…", so logout / delete-account
//  on this device does not wipe the fake database itself).
//
//  Demo login:  demo@nyx.app  /  Demo@1234      (chat passcode for locked chats: 1234)
//  Reset all mock data:  localStorage.removeItem('mockdb_nyx')  then refresh.
// =====================================================================================
import { replyLanguage } from './tools'

const DB_KEY = 'mockdb_nyx'
const now = () => new Date().toISOString()
const ago = (min) => new Date(Date.now() - min * 60000).toISOString()
const rid = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
export const wait = (ms) => new Promise(r => setTimeout(r, ms))
export const latency = () => wait(150 + Math.random() * 350)   // feels like a real server

export class MockError extends Error {
  constructor(message, status = 422, errors = {}) { super(message); this.status = status; this.errors = errors }
}
export const fail = (status, message, errors) => { throw new MockError(message, status, errors) }
export const invalid = (field, message) => fail(422, message, { [field]: [message] })

// ---------------------------------------------------------------- models ----
export const MODELS = [
  { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Llama 3.3 70B Instruct', is_free: true },
  { id: 'deepseek/deepseek-chat-v3:free', name: 'DeepSeek V3', is_free: true },
  { id: 'google/gemma-3-27b-it:free', name: 'Gemma 3 27B', is_free: true },
  { id: 'mistralai/mistral-small-3.1-24b-instruct:free', name: 'Mistral Small 3.1 24B', is_free: true },
  { id: 'qwen/qwen-2.5-72b-instruct:free', name: 'Qwen 2.5 72B Instruct', is_free: true }
]

// ------------------------------------------------------------------ seed ----
function seed() {
  const M = MODELS[0].id
  const db = {
    seq: { user: 1, project: 3, chat: 5, message: 0, library: 4 },
    users: [{ id: 1, name: 'Demo User', email: 'demo@nyx.app', password: 'Demo@1234', passcode: '1234', avatar: null, settings: { default_model: M }, email_verified_at: ago(9000), created_at: ago(9000) }],
    tokens: {}, resets: {},
    projects: [
      { id: 1, user_id: 1, name: 'University Notes', description: 'Discrete Structures, English and Islamic Studies prep', created_at: ago(7000), updated_at: ago(300) },
      { id: 2, user_id: 1, name: 'Job Portal', description: 'Laravel + Vue.js recruitment system', created_at: ago(5000), updated_at: ago(900) },
      { id: 3, user_id: 1, name: 'YouTube Scripts', description: 'Ideas and scripts for the channel', created_at: ago(3000), updated_at: ago(2000) }
    ],
    chats: [
      { id: 1, user_id: 1, title: 'Vue 3 Composition API basics', model: M, project_id: null, is_locked: false, is_archived: false, created_at: ago(60), updated_at: ago(55) },
      { id: 2, user_id: 1, title: 'Sets aur subsets samjhao', model: M, project_id: 1, is_locked: false, is_archived: false, created_at: ago(400), updated_at: ago(380) },
      { id: 3, user_id: 1, title: 'Laravel API routes structure', model: MODELS[1].id, project_id: 2, is_locked: false, is_archived: false, created_at: ago(1500), updated_at: ago(1450) },
      { id: 4, user_id: 1, title: 'Private notes', model: M, project_id: null, is_locked: true, is_archived: false, created_at: ago(3000), updated_at: ago(2900) },
      { id: 5, user_id: 1, title: 'Video hook ideas', model: MODELS[2].id, project_id: 3, is_locked: false, is_archived: false, created_at: ago(4000), updated_at: ago(3900) }
    ],
    messages: [],
    library: [
      { id: 1, user_id: 1, title: 'Study plan prompt', type: 'prompt', content: 'Make me a 7-day study plan for my exam. Topics: …. Give each day 3 tasks and a 10-question quiz at the end.', notes: 'Saved from Nyx Library', attachment_url: null, created_at: ago(2500), updated_at: ago(2500) },
      { id: 2, user_id: 1, title: 'Vue ref vs reactive', type: 'text', content: 'ref() → any value, read with .value in JS.\nreactive() → objects only, no .value.\nUse ref for primitives, reactive for forms/state objects.', notes: 'Saved from chat session', attachment_url: null, created_at: ago(58), updated_at: ago(58) },
      { id: 3, user_id: 1, title: 'Hook formula', type: 'text', content: 'Question → surprising fact → promise of the answer, all in the first 3 seconds.', notes: 'Saved from chat session', attachment_url: null, created_at: ago(3900), updated_at: ago(3900) },
      { id: 4, user_id: 1, title: 'Code review prompt', type: 'prompt', content: 'Review this code for bugs, security issues and readability. Reply with a numbered list and a fixed version.', notes: 'Saved from Nyx Library', attachment_url: null, created_at: ago(6000), updated_at: ago(6000) }
    ]
  }
  const add = (chat_id, role, content, min) => db.messages.push({ id: ++db.seq.message, chat_id, role, content, model: role === 'assistant' ? db.chats.find(c => c.id === chat_id).model : null, created_at: ago(min) })
  add(1, 'user', 'What is the difference between ref and reactive in Vue 3?', 60)
  add(1, 'assistant', '**`ref()`** wraps any value (string, number, object) and you read/write it with `.value` in JavaScript. In the template Vue unwraps it for you.\n\n**`reactive()`** only works with objects and gives you the object itself, so there is no `.value`.\n\n```js\nconst count = ref(0)\ncount.value++\n\nconst form = reactive({ email: \'\', password: \'\' })\nform.email = \'a@b.com\'\n```\n\nRule of thumb: use `ref` for single values and `reactive` for a group of related fields like a form.', 59)
  add(1, 'user', 'And when should I use computed?', 56)
  add(1, 'assistant', 'Use **`computed()`** when a value is *derived* from other reactive state, e.g. a filtered list or a full name. It is cached and only re-runs when its inputs change:\n\n```js\nconst full = computed(() => `${first.value} ${last.value}`)\n```\n\nIf you need to *do* something when state changes (call an API, save to storage), use `watch` instead.', 55)
  add(2, 'user', 'Sets aur subsets simple tareeqay sy samjhao', 400)
  add(2, 'assistant', '**Set** cheezon ka ek collection hai jis mein har cheez sirf ek dafa aati hai, jaise A = {1, 2, 3}.\n\n**Subset:** agar B ki har cheez A mein bhi ho to B ⊆ A. Misaal: {1, 2} ⊆ {1, 2, 3}.\n\n**Proper subset:** B ⊂ A jab B, A ka subset ho magar A ke barabar na ho.\n\nYaad rakhein: n elements wale set ke **2ⁿ** subsets hotay hain. {1, 2, 3} ke 2³ = 8 subsets hain (empty set ∅ samait).', 398)
  add(2, 'user', 'Power set kya hota hai?', 385)
  add(2, 'assistant', '**Power set P(A)** kisi set ke *tamaam subsets* ka set hota hai.\n\nA = {a, b} ho to:\nP(A) = { ∅, {a}, {b}, {a, b} }\n\nIs mein 2² = 4 elements hain — yani power set ka size hamesha 2ⁿ hota hai.', 380)
  add(3, 'user', 'How should I structure API routes in Laravel for a job portal?', 1500)
  add(3, 'assistant', 'Group them by version and role, and use resource controllers:\n\n```php\nRoute::prefix(\'v1\')->group(function () {\n    Route::post(\'auth/login\', [AuthController::class, \'login\']);\n    Route::middleware(\'auth:sanctum\')->group(function () {\n        Route::apiResource(\'jobs\', JobController::class);\n        Route::post(\'jobs/{job}/apply\', [ApplicationController::class, \'store\']);\n        Route::middleware(\'role:employer\')->get(\'jobs/{job}/applicants\', [ApplicationController::class, \'index\']);\n    });\n});\n```\n\nKeep validation in Form Requests and return API Resources so the Vue frontend always gets the same shape.', 1450)
  add(4, 'user', 'Note to self: finish the English play script by Friday.', 3000)
  add(4, 'assistant', 'Got it — reminder noted: **finish the English play script by Friday.** Want me to break it into small daily tasks?', 2900)
  add(5, 'user', 'Give me 3 hook ideas for a video about hidden bank fees', 4000)
  add(5, 'assistant', '1. "Your bank took money from you last month — and you probably didn\'t notice."\n2. "There\'s a fee on your statement with a name designed to be ignored."\n3. "I checked 12 months of statements. Here\'s what I was paying for nothing."', 3900)
  return db
}

// ------------------------------------------------------------ persistence ----
let cache = null
export function db() {
  if (cache) return cache
  try { cache = JSON.parse(localStorage.getItem(DB_KEY)) } catch { cache = null }
  if (!cache || !cache.users) { cache = seed(); persist() }
  return cache
}
export function persist() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(cache)) }
  catch { fail(507, 'Mock storage is full (browser localStorage). Delete some Library files and try again.') }
}
export const nextId = (k) => ++db().seq[k]

// ------------------------------------------------------------------ auth ----
export function issueToken(user, remember) {
  const t = rid(), r = remember ? rid() : null
  db().tokens[t] = user.id; if (r) db().tokens[r] = user.id
  persist(); return { access_token: t, remember_token: r }
}
export function userFromToken(t, r) {
  const d = db(), id = d.tokens[t] ?? d.tokens[r]
  const u = id != null && d.users.find(u => u.id === id)
  if (!u) fail(401, 'Unauthenticated.')
  return u
}
export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, avatar_url: u.avatar || null, email_verified_at: u.email_verified_at, created_at: u.created_at, settings: { ...u.settings } })
export function dropTokens(userId) { const t = db().tokens; for (const k of Object.keys(t)) if (t[k] === userId) delete t[k] }

// -------------------------------------------------------------- AI replies ----
const strip = (s = '') => String(s).replace(/\n*\[nyx-context\][\s\S]*?\[\/nyx-context\]/g, '').replace(/^(\[[^\]]+\]\s*)+/, '').trim()
const ctxOf = (s = '') => (String(s).match(/\[nyx-context\]([\s\S]*?)\[\/nyx-context\]/) || [])[1] || ''
const pick = (arr, seed) => arr[Math.abs([...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % arr.length]

export function mockReply(raw, model) {
  const text = strip(raw), ctx = ctxOf(raw), tags = (String(raw).match(/^(\[[^\]]+\]\s*)+/) || [''])[0]
  const lang = replyLanguage(text) || 'English', ur = /Urdu/.test(lang)
  const name = MODELS.find(m => m.id === model)?.name || 'Nyx'
  const t = text.toLowerCase()
  const T = (en, ru) => (ur ? ru : en)

  // "Create image" caption
  if (/generated an image with this prompt/i.test(ctx)) return T(`Here's your picture of “${text}” — a soft, colourful scene made just for you. 🎨`, `Ye rahi aap ki “${text}” wali tasveer — rangeen aur khaas aap ke liye. 🎨`)

  // Maps
  if (/\[Maps\]/i.test(tags)) return T(
    `Here are a few good options near you for **${text.replace(/\(.*?\)/g, '').trim()}**:\n\n1. **Cafe Aylanto** – quiet, good for working, ~1.2 km\n2. **The Bun Spot** – quick bites and fair prices, ~800 m\n3. **Green Leaf Bistro** – healthy menu, outdoor seating, ~2 km\n\n*(Mock data – places are examples, not live results.)*`,
    `Aap ke qareeb **${text.replace(/\(.*?\)/g, '').trim()}** ke liye kuch achi jagahen:\n\n1. **Cafe Aylanto** – khamosh mahol, ~1.2 km\n2. **The Bun Spot** – jaldi khana, munasib qeemat, ~800 m\n3. **Green Leaf Bistro** – healthy menu, bahar baithne ki jagah, ~2 km\n\n*(Mock data – ye misaal ki jagahen hain, live results nahi.)*`)

  if (/^continue$/i.test(text)) return T('Continuing from where I stopped: the key idea is to keep each step small and test it before moving on. Want an example?', 'Jahan ruka tha wahan sy: asal baat ye hai ky har step chhota rakhein aur aagy barhny sy pehle test karein. Misaal chahiye?')

  const parts = []
  // greeting
  if (/^(hi|hello|hey|salam|assalam|aoa|asalam)/i.test(t)) parts.push(T(`Hello! 👋 I'm Nyx (running on ${name}, mock mode). How can I help you today?`, `Wa alaikum assalam! 👋 Main Nyx hoon (${name}, mock mode). Bataein, aaj kya madad karoon?`))

  // attached files
  const files = [...ctx.matchAll(/Attached file "([^"]+)":\n([\s\S]*?)(?=\n\nAttached file "|\n\nProject |$)/g)]
  for (const [, fname, body] of files) {
    const words = body.trim().split(/\s+/).filter(Boolean).length, lines = body.trim().split('\n').filter(Boolean)
    parts.push(T(`📎 I read **${fname}** (${words} words). It starts with:\n> ${lines.slice(0, 2).join(' ').slice(0, 180)}…`, `📎 Maine **${fname}** parh li (${words} alfaaz). Shuru mein likha hai:\n> ${lines.slice(0, 2).join(' ').slice(0, 180)}…`))
  }
  for (const [, fname] of ctx.matchAll(/attached (?:an image|a file) "([^"]+)"/g)) parts.push(T(`I can see you attached **${fname}**, but in mock mode I can't open it. Tell me what's in it.`, `Aap ne **${fname}** lagayi hai, magar mock mode mein main isko khol nahi sakta. Bata dein is mein kya hai.`))

  // web results
  const web = [...ctx.matchAll(/\[(\d)\] ([^:\n]+):/g)].map(m => m[2])
  if (web.length) parts.push(T(`From the web results (${web.map(w => `*${w}*`).join(', ')}):`, `Web results (${web.map(w => `*${w}*`).join(', ')}) ke mutabiq:`))

  if (/think step by step/i.test(ctx)) parts.push(T('**Reasoning:** first I split the question into parts, then answer each part, then check the result.', '**Soch:** pehle sawal ko hisson mein toRa, phir har hissay ka jawab diya, phir check kiya.'))

  // topic answers
  const q = text.replace(/^(hi|hello|hey|salam|assalam[^\s,]*|aoa|asalam[^\s,]*)[\s,!.]*/i, '').replace(/[?.!]+$/, '') || text, short = q.split(/\s+/).length <= 6
  const topic = short ? q : T('this', 'is')
  if (/code|function|bug|error|vue|laravel|php|javascript|js\b|python|api/i.test(t)) parts.push(T(
    (short ? `Here's a simple example for **${topic}**:` : `Here's a simple example to get you started:`) + `\n\n\`\`\`js\n// example\nfunction solve(input) {\n  // 1. check the input\n  if (!input) return null\n  // 2. do the work\n  return input.trim()\n}\n\`\`\`\n\nRun it, check the console, and tell me the exact error if something breaks.`,
    (short ? `**${topic}** ke liye ek simple misaal:` : `Shuru karne ke liye ek simple misaal:`) + `\n\n\`\`\`js\n// misaal\nfunction solve(input) {\n  // 1. input check karein\n  if (!input) return null\n  // 2. kaam karein\n  return input.trim()\n}\n\`\`\`\n\nIsko chala ky console dekhein, aur koi error aaye to exact message bhejein.`))
  else if (/write a detailed research report/i.test(ctx)) parts.push(T(
    `## Summary\n${short ? `**${topic}**` : 'This'} is a broad topic; here is a short overview.\n\n## Key facts\n- It has a clear definition and a few main parts.\n- People use it in study, work and daily life.\n\n## Different views\nSome see it as simple, others as complex — it depends on the depth you need.\n\n## Conclusion\nStart with the basics, then go deeper with examples.`,
    `## Khulasa\n${short ? `**${topic}**` : 'Ye'} ek wasee mauzoo hai; ye raha mukhtasar jaiza.\n\n## Aham baatein\n- Iski ek wazeh tareef aur chand bunyadi hissay hain.\n- Log isko parhai, kaam aur rozmarra zindagi mein istemal karte hain.\n\n## Mukhtalif nazariye\nKuch isko aasan samajhte hain, kuch mushkil — ye gehrai par munhasir hai.\n\n## Nateeja\nPehle bunyadi cheezen, phir misaalon ke saath gehrai mein jayen.`))
  else if (!parts.length || q.split(/\s+/).length > 1) parts.push(pick([
    T(`Good question! ${short ? `**${topic}** — ` : ''}In short: break it into small parts, understand each one, then connect them.\n\n1. Start with the definition.\n2. Look at one simple example.\n3. Try a small exercise yourself.\n\nWant me to go deeper on any step?`, `Acha sawal! ${short ? `**${topic}** — ` : ''}Mukhtasar yeh ky isko chhote hisson mein torein, har hissa samjhein, phir sab jor dein.\n\n1. Pehle tareef samjhein.\n2. Ek aasan misaal dekhein.\n3. Khud ek chhoti mashq karein.\n\nKisi step par mazeed tafseel chahiye?`),
    T(`Sure! Here's a quick answer${short ? ` about **${topic}**` : ''}:\n\n- **What it is:** the core idea in one line.\n- **Why it matters:** it saves time and avoids mistakes.\n- **How to use it:** practice with a real example.\n\n*(This is a mock reply – no real AI is connected.)*`, `Zaroor! ${short ? `**${topic}** ke baray mein ` : ''}Mukhtasar jawab:\n\n- **Kya hai:** asal khayal ek line mein.\n- **Kyun zaroori:** waqt bachata hai aur ghaltiyan kam.\n- **Kaise istemal karein:** asal misaal ke saath mashq karein.\n\n*(Ye mock jawab hai – koi asal AI connected nahi.)*`)
  ], text))
  return parts.join('\n\n')
}

// image for "Create image": drawn on a canvas (no image service) -> JPEG data URL
export function mockImage(prompt = '') {
  const c = document.createElement('canvas'); c.width = c.height = 768
  const g = c.getContext('2d'), h = [...prompt].reduce((a, ch) => (a * 33 + ch.charCodeAt(0)) >>> 0, 5381)
  const hue = h % 360, grad = g.createLinearGradient(0, 0, 768, 768)
  grad.addColorStop(0, `hsl(${hue},70%,55%)`); grad.addColorStop(1, `hsl(${(hue + 120) % 360},70%,35%)`)
  g.fillStyle = grad; g.fillRect(0, 0, 768, 768)
  let s = h; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < 14; i++) { g.beginPath(); g.fillStyle = `hsla(${(hue + rnd() * 160) % 360},80%,${50 + rnd() * 30}%,.35)`; g.arc(rnd() * 768, rnd() * 768, 40 + rnd() * 160, 0, Math.PI * 2); g.fill() }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 600, 768, 168)
  g.fillStyle = '#fff'; g.font = '600 34px system-ui, sans-serif'; g.textAlign = 'center'
  const words = prompt.split(/\s+/), lines = ['']; for (const w of words) { if ((lines[lines.length - 1] + ' ' + w).length > 34) lines.push(w); else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + w).trim() }
  lines.slice(0, 2).forEach((l, i) => g.fillText(l, 384, 660 + i * 44))
  g.font = '500 18px system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('Nyx · mock image', 384, 750)
  return c.toDataURL('image/jpeg', 0.85)
}

// file -> data URL (pictures are made smaller so localStorage does not fill up)
export async function fileToDataUrl(file, max = 600000) {
  if (file.type?.startsWith('image/') && file.size > max / 1.4) {
    try {
      const bmp = await createImageBitmap(file)
      for (const side of [1024, 768, 512, 320]) {
        const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
        const u = c.toDataURL('image/jpeg', 0.8); if (u.length <= max) return u
      }
    } catch {}
  }
  if (file.size > max / 1.4) return null   // too big to keep in the mock database
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file) })
}
export function dataUrlToBlob(u) {
  const [head, body = ''] = u.split(','), type = (head.match(/^data:([^;,]+)/) || [])[1] || 'application/octet-stream'
  if (!/;base64/.test(head)) return new Blob([decodeURIComponent(body)], { type })
  const bin = atob(body), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i)
  return new Blob([a], { type })
}
