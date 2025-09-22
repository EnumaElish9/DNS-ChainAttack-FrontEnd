<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
</script>

<template>
  <div class="page">
    <h2>Page Two</h2>
    <button type="button" @click="count++">计数：{{ count }}</button>
  </div>
</template>

<style scoped>
.page {
  padding: 16px;
}
button {
  padding: 6px 12px;
}
</style>



