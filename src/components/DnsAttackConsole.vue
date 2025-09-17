<script setup lang="ts">
import { onMounted, ref } from 'vue'

// 引入 CDN 的 Chart.js：在运行时通过插入 script 标签
const chartLoaded = ref(false)
onMounted(() => {
  const existed = document.querySelector('script[src="https://cdn.jsdelivr.net/npm/chart.js"]')
  if (!existed) {
    const s = document.createElement('script')
    s.src = 'https://cdn.jsdelivr.net/npm/chart.js'
    s.onload = () => { chartLoaded.value = true }
    document.head.appendChild(s)
  } else {
    chartLoaded.value = true
  }
})
</script>

<template>
  <div class="container">
    <h1>DNS攻击模拟控制台</h1>
    <div class="control-panel">
      <h2>控制操作</h2>
      <div class="buttons">
        <button id="btn-deploy">1. 部署攻击链</button>
        <button id="btn-attack">2. 开始攻击并生成效果动画</button>
      </div>
    </div>
    <div class="status-panel">
      <h2>实时状态与输出</h2>
      <div id="status">等待操作...</div>
    </div>
    <div class="result-panel">
      <h2>攻击流量规模时变曲线</h2>
      <div class="result-display-container">
        <canvas id="live-chart-canvas"></canvas>
        <video id="result-video" controls autoplay loop muted playsinline>您的浏览器不支持视频播放。</video>
      </div>
    </div>
  </div>
</template>

<style scoped>
.container { width: 90%; margin: auto; background: #fff; padding: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
h1 { color: #5a5a5a; text-align: center; }
.buttons { display: flex; justify-content: space-around; flex-wrap: wrap; gap: 15px; }
button { background-color: #007bff; color: white; border: none; padding: 12px 20px; border-radius: 5px; cursor: pointer; font-size: 16px; }
button:disabled { background-color: #aaa; cursor: not-allowed; }
.result-display-container { position: relative; min-height: 300px; background: #f9f9f9; border: 1px solid #ddd; border-radius: 5px; margin-top: 10px; }
#live-chart-canvas { display: none; }
#result-video { max-width: 100%; border-radius: 4px; display: none; background-color: #000; }
</style>


