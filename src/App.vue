<template>
  <router-view v-slot="{ Component }">
    <transition name="page" mode="out-in"><component :is="Component" /></transition>
  </router-view>
  <div class="toasts">
    <transition-group name="toast">
      <div v-for="t in ui.toasts" :key="t.id" class="toast" :class="t.type">{{ t.text }}</div>
    </transition-group>
  </div>
</template>
<script setup>
import { useUi } from './store/ui'
const ui = useUi()
</script>
