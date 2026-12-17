// Reads the text inside Word / PowerPoint / Excel / PDF files in the browser, so the AI gets the file's content.
// The readers are loaded only when such a file is attached (no extra files on normal page loads).
const ZIP = /\.(docx|pptx|xlsx)$/i
export const canExtract = (name = '', type = '') => ZIP.test(name) || /\.pdf$/i.test(name) || type === 'application/pdf'
const xmlText = (xml) => xml
  .replace(/<\/(w:p|a:p|si|row)>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/\n{3,}/g, '\n\n').trim()
async function toBytes(src) {
  if (src instanceof Blob) return new Uint8Array(await src.arrayBuffer())
  const b64 = String(src).split(',')[1] || '', bin = atob(b64), u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return u
}
export async function extractText(name, type, src) {
  try {
    const bytes = await toBytes(src)
    if (/\.pdf$/i.test(name) || type === 'application/pdf') {
      const pdfjs = await import('pdfjs-dist/build/pdf.min.mjs')
      pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      const doc = await pdfjs.getDocument({ data: bytes }).promise, out = []
      for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
        const c = await (await doc.getPage(i)).getTextContent()
        out.push(c.items.map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('').trim())
      }
      return out.join('\n\n').trim() || null
    }
    if (ZIP.test(name)) {
      const JSZip = (await import('jszip')).default, zip = await JSZip.loadAsync(bytes)
      const files = /\.docx$/i.test(name) ? ['word/document.xml']
        : /\.pptx$/i.test(name) ? Object.keys(zip.files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)))
        : ['xl/sharedStrings.xml']
      const parts = []
      for (const f of files) { const x = await zip.file(f)?.async('string'); if (x) parts.push(xmlText(x)) }
      return parts.join('\n\n').trim() || null
    }
  } catch (e) { console.warn('[extract]', name, e.message) }
  return null
}
