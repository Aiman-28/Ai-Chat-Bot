<template>
  <!-- Password box with a show / hide (eye) button, same look as the other neumorphic inputs -->
  <div class="ib pwbox" :class="{ bad: error }">
    <Icon name="lock" :size="14"/>
    <input :type="show ? 'text' : 'password'" :value="modelValue" :placeholder="placeholder" :autocomplete="autocomplete"
      @input="$emit('update:modelValue', $event.target.value)" @blur="$emit('blur')" />
    <button type="button" class="eye" :title="show ? 'Hide password' : 'Show password'" @click="show = !show">
      <Icon :name="show ? 'eyeoff' : 'eye'" :size="16"/>
    </button>
  </div>
  <p v-if="error" class="ferr">{{ error }}</p>
</template>
<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'
defineProps({ modelValue: String, placeholder: { type: String, default: 'Password' }, error: String, autocomplete: { type: String, default: 'current-password' } })
defineEmits(['update:modelValue', 'blur'])
const show = ref(false)
</script>
