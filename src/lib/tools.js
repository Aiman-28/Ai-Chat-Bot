import { mockImage } from './mockServer'
// Chat-bar tools: turn the selected features (+ menu) into real work before the message goes to the API.
// The extra text we add is wrapped in [nyx-context] … [/nyx-context] so it can be hidden when the chat is shown again.
const OPEN = '\n\n[nyx-context]\n', CLOSE = '\n[/nyx-context]'
const TEXT_EXT = /\.(txt|md|csv|tsv|json|xml|html?|css|js|ts|jsx|tsx|vue|py|java|c|cpp|cs|php|rb|go|rs|sql|ya?ml|ini|log|sh)$/i
const MAX_FILE_CHARS = 12000

// remove what Nyx added, so you only see your own words (also for messages loaded from the server)
export function stripContext(s = '') {
  return String(s).replace(/\n*\[nyx-context\][\s\S]*?\[\/nyx-context\]/g, '').replace(/^(\[(?:Create image|Web search|Deep research|Thinking|Deeper Research|Maps)\]\s*)+/i, '').trim()
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])

// Web search (MOCK): no Wikipedia call – 3 made-up results built from the question -> [{ title, url, text }]
export async function webSearch(query, limit = 3) {
  await new Promise(r => setTimeout(r, 400))
  const topic = query.replace(/^(\[[^\]]+\]\s*)+/, '').replace(/[?.!]+$/, '').trim().slice(0, 60) || 'Search'
  const T = topic[0].toUpperCase() + topic.slice(1)
  const url = (t) => 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(t)
  return [
    { title: T, url: url(T), text: `${T} is a topic with a clear definition, a short history and many everyday uses.` },
    { title: `${T} (overview)`, url: url(T + ' overview'), text: `An overview of ${topic}: the main ideas, common examples and where people use it.` },
    { title: `History of ${topic}`, url: url('History of ' + T), text: `How ${topic} developed over time and the key people and events behind it.` }
  ].slice(0, limit)
}

// text of an attached file (data-URL) if it is a text file
export function fileText(f) {
  if (f?.text) return f.text.length > MAX_FILE_CHARS ? f.text.slice(0, MAX_FILE_CHARS) + '\n…(file cut here)' : f.text   // Word / PDF / PowerPoint / Excel text read in the browser
  if (!f?.url?.startsWith('data:')) return null
  const isText = (f.type || '').startsWith('text/') || /json|xml|javascript|csv/.test(f.type || '') || TEXT_EXT.test(f.name || '')
  if (!isText) return null
  try {
    const [, meta, data] = f.url.match(/^data:([^,]*),(.*)$/s) || []
    const raw = /;base64/.test(meta) ? new TextDecoder().decode(Uint8Array.from(atob(data), c => c.charCodeAt(0))) : decodeURIComponent(data)
    return raw.length > MAX_FILE_CHARS ? raw.slice(0, MAX_FILE_CHARS) + '\n…(file cut here)' : raw
  } catch { return null }
}

/**
 * Build what is sent to the API for one message.
 * modes: { web, deep, think, image }  files: [{ name, type, url }]
 * onStatus(text) shows progress ("Searching the web…") in the chat.
 * returns { apiText, sources }
 */
// ---- reply language = the language you write in ----
const RU = /\b(hai|hain|hy|h|hn|kya|kia|kyu|kyun|mein|ma|mai|mujhe|mujhy|muje|ap|aap|tum|kr|kro|karo|krna|karna|krty|krein|nahi|nhi|nh|bhi|b|ka|ki|ke|ko|se|sy|ye|yeh|wo|woh|acha|theek|thk|kaise|kese|bata|btao|bta|kuch|sab|hum|apna|isko|usko|lekin|aur|or|jo|jab|tak|wala|wali|raha|rahi|chahiye|chahye|mera|meri|tera|kaun|kahan|kab)\b/gi
export function replyLanguage(text = '') {
  const t = String(text)
  if (/[\u0600-\u06FF]/.test(t)) return 'Urdu (Urdu script)'
  const words = t.toLowerCase().match(/[a-z']+/g) || []
  const hits = (t.match(RU) || []).length
  if (words.length && hits >= Math.max(1, Math.ceil(words.length * 0.25))) return 'Roman Urdu (Urdu written in English letters, like "aap kaise hain")'
  if (/[^\x00-\x7F]/.test(t.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '')) ) return null   // other script: answer in that same language
  return 'English'
}
export function languageRule(text) {
  const l = replyLanguage(text)
  return l ? `Reply ONLY in ${l}, the language the user wrote in. Never answer in Chinese or any other language unless the user asks.` : 'Reply in the same language the user wrote in. Never switch to Chinese or another language.'
}
export async function prepareMessage(text, files = [], modes = {}, onStatus = () => {}) {
  const parts = [languageRule(text)], sources = []
  // only "Web search" calls Wikipedia (1 request). Deep research / Thinking are instructions for the AI – no extra calls.
  if (modes.web) {
    onStatus('Searching the web…')
    try { sources.push(...await webSearch(text, 3)) } catch {}
    if (sources.length) parts.push('Use these web results (Wikipedia) to answer and mention the source titles:\n' + sources.map((s, i) => `[${i + 1}] ${s.title}: ${s.text}`).join('\n'))
    else parts.push('(Web search found nothing useful – answer from your own knowledge and say so.)')
  }
  if (modes.deep) parts.push('Write a detailed research report: a short summary first, then sections with headings, key facts, different points of view and a conclusion.')
  if (modes.think) parts.push('Think step by step: show your reasoning briefly, then give a clear final answer.')
  for (const f of files) {
    const t = fileText(f)
    if (t != null) parts.push(`Attached file "${f.name}":\n${t}`)
    else if ((f.type || '').startsWith('image')) parts.push(`The user attached an image "${f.name}". You cannot see images; ask them to describe it if needed.`)
    else parts.push(`The user attached a file "${f.name}" (${f.type || 'unknown type'}) that cannot be read as text.`)
  }
  onStatus('')
  return { apiText: text + OPEN + parts.join('\n\n') + CLOSE, sources }
}

// Create image (MOCK): drawn in the browser on a canvas (no image service) -> data: URL
export function imageUrl(prompt) { return mockImage(prompt) }
export function loadImage(url, ms = 90000) {
  return withTimeout(new Promise((res, rej) => { const i = new Image(); i.onload = () => setTimeout(() => res(url), 900); i.onerror = () => rej(new Error('The image could not be made. Please try again.')); i.src = url }), ms)
}

// The server accepts at most 4000 characters per message ("The message field must not be greater than 4000 characters").
// Your own text is kept; the hidden context (file text, search results) is shortened to fit.
export const MAX_MESSAGE = 4000
export function fitMessage(text, max = MAX_MESSAGE) {
  text = String(text || ''); if (text.length <= max) return { text, cut: false }
  const re = /\n*\[nyx-context\][\s\S]*?\[\/nyx-context\]/g
  const blocks = text.match(re) || [], own = text.replace(re, '')
  const note = '\n…(the rest was cut: the server allows only ' + max + ' characters per message)'
  if (!blocks.length || own.length + 60 >= max) return { text: text.slice(0, max - note.length) + note, cut: true }
  let room = max - own.length - note.length - blocks.length * 40
  const total = blocks.reduce((n, b) => n + b.length, 0)
  const out = blocks.map(b => { const inner = b.replace(/^\n*\[nyx-context\]\n?/, '').replace(/\n?\[\/nyx-context\]$/, ''); const keep = Math.max(0, Math.floor(room * (b.length / total))); return OPEN + inner.slice(0, keep) + (inner.length > keep ? note : '') + CLOSE })
  let i = 0; const res = text.replace(re, () => out[i++])
  return { text: res.slice(0, max), cut: true }
}
