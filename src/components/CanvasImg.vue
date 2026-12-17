<template>
  <canvas v-if="drawable" ref="cv" v-bind="$attrs" :class="['cimg', fit]"></canvas>
  <img v-else :src="src" v-bind="$attrs" />
</template>
<script setup>
// Shows a picture WITHOUT a Network row: data: URLs and Blobs are decoded in memory and drawn on a canvas.
// (An <img> with a data:/blob: src shows up in DevTools → Network.) Normal http(s) links fall back to <img>.
import { ref, computed, watch, nextTick } from 'vue'
defineOptions({ inheritAttrs: false })
const props = defineProps({ src: [String, Blob], fit: { type: String, default: 'cover' } })
const cv = ref(null)
const drawable = computed(() => props.src instanceof Blob || (typeof props.src === 'string' && props.src.startsWith('data:')))
function toBlob(s) {
  if (s instanceof Blob) return s
  const [head, body = ''] = s.split(','), type = (head.match(/^data:([^;,]+)/) || [])[1] || 'image/png'
  if (!/;base64/.test(head)) return new Blob([decodeURIComponent(body)], { type })
  const bin = atob(body), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return new Blob([u], { type })
}
watch([() => props.src, cv], async () => {
  await nextTick(); const c = cv.value; if (!c || !drawable.value) return
  try {
    const bmp = await createImageBitmap(toBlob(props.src)), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.()
  } catch {}
}, { immediate: true })
</script>
<style scoped>.cimg{display:block;max-width:100%}.cimg.cover{object-fit:cover}.cimg.contain{object-fit:contain}</style>
