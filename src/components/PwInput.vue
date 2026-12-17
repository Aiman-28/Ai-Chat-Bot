<template>
  <!-- password / passcode box with a show-hide (eye) button – Settings style -->
  <div class="pwi" :class="{ code: digits }">
    <input :type="show ? 'text' : 'password'" class="input" :class="{ code: digits }" :value="modelValue" :placeholder="placeholder"
      :inputmode="digits ? 'numeric' : undefined" :maxlength="digits ? 6 : undefined" :autocomplete="autocomplete"
      @input="onInput" />
    <button type="button" class="eye" :title="show ? 'Hide' : 'Show'" @click="show = !show"><Icon :name="show ? 'eyeoff' : 'eye'" :size="17"/></button>
  </div>
</template>
<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'
const props = defineProps({ modelValue: String, placeholder: String, digits: Boolean, autocomplete: { type: String, default: 'off' } })
const emit = defineEmits(['update:modelValue'])
const show = ref(false)
function onInput(e) {
  let v = e.target.value
  if (props.digits) { v = v.replace(/\D/g, ''); e.target.value = v }   // passcode: numbers only
  emit('update:modelValue', v)
}
</script>
<style scoped>
.pwi{position:relative}
.pwi.code{max-width:220px}
.pwi.code .input{max-width:none;width:100%}
.pwi .input{padding-right:46px}
.eye{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:32px;height:32px;border-radius:9px;display:grid;place-items:center;color:#8d8a99;transition:.2s}
.eye:hover{color:#8f6cf0;box-shadow:inset 2px 2px 5px #cbcbcb,inset -2px -2px 5px #fff}
</style>
