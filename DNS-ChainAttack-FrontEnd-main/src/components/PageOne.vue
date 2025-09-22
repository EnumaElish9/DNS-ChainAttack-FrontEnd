<script setup lang="ts">
import { ref } from 'vue'

const message = ref('这是 PageOne 页面')
</script>

<template>
  <div class="page">
    <h2>Page One</h2>
    <p>{{ message }}</p>
  </div>
</template>

<style scoped>
.page {
  padding: 16px;
}
</style>



