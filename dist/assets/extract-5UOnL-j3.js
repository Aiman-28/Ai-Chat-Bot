const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/jszip.min-zznAdGul.js","assets/_commonjsHelpers-Cpj98o6Y.js"])))=>i.map(i=>d[i]);
import{$ as f}from"./index-DeeY6hxY.js";const u=/\.(docx|pptx|xlsx)$/i,w=(t="",i="")=>u.test(t)||/\.pdf$/i.test(t)||i==="application/pdf",d=t=>t.replace(/<\/(w:p|a:p|si|row)>/g,`
`).replace(/<w:tab\/>/g,"	").replace(/<[^>]+>/g,"").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&").replace(/\n{3,}/g,`

`).trim();async function _(t){if(t instanceof Blob)return new Uint8Array(await t.arrayBuffer());const i=String(t).split(",")[1]||"",o=atob(i),s=new Uint8Array(o.length);for(let e=0;e<o.length;e++)s[e]=o.charCodeAt(e);return s}async function m(t,i,o){var s;try{const e=await _(o);if(/\.pdf$/i.test(t)||i==="application/pdf"){const l=await f(()=>import("./pdf.min-N4RGOxZg.js"),[]);l.GlobalWorkerOptions.workerSrc=(await f(async()=>{const{default:r}=await import("./pdf.worker.min-ocdtAcA3.js");return{default:r}},[])).default;const c=await l.getDocument({data:e}).promise,p=[];for(let r=1;r<=Math.min(c.numPages,60);r++){const a=await(await c.getPage(r)).getTextContent();p.push(a.items.map(n=>n.str+(n.hasEOL?`
`:" ")).join("").trim())}return p.join(`

`).trim()||null}if(u.test(t)){const l=(await f(async()=>{const{default:a}=await import("./jszip.min-zznAdGul.js").then(n=>n.j);return{default:a}},__vite__mapDeps([0,1]))).default,c=await l.loadAsync(e),p=/\.docx$/i.test(t)?["word/document.xml"]:/\.pptx$/i.test(t)?Object.keys(c.files).filter(a=>/^ppt\/slides\/slide\d+\.xml$/.test(a)).sort((a,n)=>parseInt(a.match(/\d+/))-parseInt(n.match(/\d+/))):["xl/sharedStrings.xml"],r=[];for(const a of p){const n=await((s=c.file(a))==null?void 0:s.async("string"));n&&r.push(d(n))}return r.join(`

`).trim()||null}}catch(e){console.warn("[extract]",t,e.message)}return null}export{w as c,m as e};
