// Copy text everywhere: navigator.clipboard works only on https / localhost,
// so on http://10.0.x.x:5173 (network) a hidden textarea + execCommand('copy') is used.
export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) { try { await navigator.clipboard.writeText(text); return true } catch {} }
  const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:-1000px;opacity:0'
  document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy') } catch {} t.remove(); return ok
}
// features the browser allows only on https / localhost
export const secureOnly = (what) => `${what} works only on https or localhost. On the network address open Chrome → chrome://flags → "Insecure origins treated as secure", add ${location.origin} and restart Chrome.`
