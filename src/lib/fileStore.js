// Tiny IndexedDB wrapper: keeps the actual file data (Blobs) of the Library in this browser.
// (localStorage is ~5 MB and text-only; IndexedDB can hold large files.)
const DB = 'nyx-library', STORE = 'files'
let dbp
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  return dbp
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(STORE, mode); const out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out?.result); t.onerror = () => rej(t.error) }) }

export const putBlob = (id, blob) => tx('readwrite', s => s.put(blob, id))
export const getBlob = (id) => tx('readonly', s => s.get(id))
export const delBlob = (id) => tx('readwrite', s => s.delete(id))
// "data:image/png;base64,…" -> Blob
// decoded in memory (a fetch() of a data: URL would show up as a row in DevTools → Network)
export async function dataUrlToBlob(url) {
  const [head, body = ''] = String(url).split(','), type = (head.match(/^data:([^;,]+)/) || [])[1] || 'application/octet-stream'
  if (!/;base64/.test(head)) return new Blob([decodeURIComponent(body)], { type })
  const bin = atob(body), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return new Blob([u], { type })
}
// Blob -> "data:…" (needed to attach a library file to a chat message)
export const blobToDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob) })
