<script setup lang="ts">
import { ref, computed } from 'vue'
import HelloWorld from './components/HelloWorld.vue'
import PageOne from './components/PageOne.vue'
import PageTwo from './components/PageTwo.vue'
import RealNetworkSurvey from './components/RealNetworkSurvey.vue'
import DnsDashboard from './components/DnsDashboard.vue'
import DnsAttackConsole from './components/DnsAttackConsole.vue'
import TopologyDesigner from './components/TopologyDesigner.vue'

type MenuKey = 'hello' | 'page1' | 'page2' | 'survey' | 'dns_dashboard' | 'dns_attack' | 'topology_designer'

const menuItems: Array<{ key: MenuKey; label: string }> = [
  { key: 'hello', label: 'HelloWorld' },
  { key: 'page1', label: 'Page One' },
  { key: 'page2', label: 'Page Two' },
  { key: 'survey', label: '实网节点测绘' },
  { key: 'dns_dashboard', label: 'DNS 仪表盘' },
  { key: 'dns_attack', label: 'DNS 攻击控制台' },
  { key: 'topology_designer', label: '拓扑设计' },
]

const activeKey = ref<MenuKey>('hello')

const componentMap = {
  hello: HelloWorld,
  page1: PageOne,
  page2: PageTwo,
  survey: RealNetworkSurvey,
  dns_dashboard: DnsDashboard,
  dns_attack: DnsAttackConsole,
  topology_designer: TopologyDesigner,
} as const

const ActiveComp = computed(() => componentMap[activeKey.value])
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <h3 class="brand">示例页面</h3>
      <ul>
        <li v-for="item in menuItems" :key="item.key">
          <button :class="['nav-btn', { active: activeKey === item.key }]" @click="activeKey = item.key">
            {{ item.label }}
          </button>
        </li>
      </ul>
    </aside>
    <main class="content">
      <component :is="ActiveComp" v-bind="activeKey === 'hello' ? { msg: 'Vite + Vue' } : {}" />
    </main>
  </div>
</template>

<style scoped>
.layout { min-height: 100vh; }
.sidebar { position: fixed; top: 0; bottom: 0; left: 0; width: 220px; border-right: 1px solid #e5e7eb; padding: 16px; overflow: auto; background: #fff; }
.brand {
  margin: 0 0 12px 0;
  font-size: 16px;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
.nav-btn {
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
}
.nav-btn:hover {
  background: #f3f4f6;
}
.nav-btn.active {
  background: #e5e7eb;
}
.content { padding: 16px; margin-left: 220px; }
</style>
