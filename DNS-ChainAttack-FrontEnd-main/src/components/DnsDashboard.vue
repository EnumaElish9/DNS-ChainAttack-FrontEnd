<script setup lang="ts">
import { ref } from 'vue'

type BackendNode = { name: string; ip: string; version: string; params: { retries?: number; max_ncache_ttl?: number } }
type FrontendNode = { name: string; ip: string; version: string; params: { policy: string; backend_count: number }; backends_detailed: BackendNode[] }

// 演示数据（可替换为后端返回的数据）
const frontendNodes = ref<FrontendNode[]>([
  {
    name: 'DRS_1_in',
    ip: '172.20.0.10',
    version: '1.8.3',
    params: { policy: 'firstAvailable', backend_count: 2 },
    backends_detailed: [
      { name: 'bind9-1', ip: '172.20.0.21', version: '9.18', params: { retries: 2, max_ncache_ttl: 600 } },
      { name: 'bind9-2', ip: '172.20.0.22', version: '9.18', params: { retries: 2, max_ncache_ttl: 600 } },
    ],
  },
])

// 创建节点弹窗
const showCreate = ref(false)
const form = ref({
  node_type: 'frontend',
  name: '',
  version: 'latest',
  ip: '',
  policy: 'firstAvailable',
  backend_ips: '',
  retries: 2,
  max_ncache_ttl: 600,
})

function resetForm() {
  form.value = { node_type: 'frontend', name: '', version: 'latest', ip: '', policy: 'firstAvailable', backend_ips: '', retries: 2, max_ncache_ttl: 600 }
}

function createNode() {
  const f = form.value
  if (!f.name || !f.ip) {
    alert('请填写名称与IP')
    return
  }
  if (f.node_type === 'frontend') {
    const backends = f.backend_ips
      .split(',')
      .map(v => v.trim())
      .filter(Boolean)
      .map((ip, i) => ({ name: `bind9-${i + 1}`, ip, version: '9.18', params: { retries: 2, max_ncache_ttl: 600 } }))
    frontendNodes.value.push({
      name: f.name,
      ip: f.ip,
      version: f.version,
      params: { policy: f.policy, backend_count: backends.length },
      backends_detailed: backends,
    })
  } else {
    // 后端节点：追加到第一个前端下面（演示）
    if (frontendNodes.value.length > 0) {
      frontendNodes.value[0].backends_detailed.push({ name: f.name, ip: f.ip, version: f.version, params: { retries: f.retries, max_ncache_ttl: f.max_ncache_ttl } })
      frontendNodes.value[0].params.backend_count = frontendNodes.value[0].backends_detailed.length
    }
  }
  showCreate.value = false
  resetForm()
}

function onEdit(card: HTMLElement) {
  const container = card.querySelector('.param-grid')
  if (!container) return
  card.classList.add('editing')
}
function onCancel(card: HTMLElement) {
  card.classList.remove('editing')
}
function onSave(card: HTMLElement) {
  // 简化：仅退出编辑态（真实逻辑可提交后端）
  card.classList.remove('editing')
  alert('参数已保存（演示）')
}
function onDelete(node: { name: string }, list: any[]) {
  const idx = list.findIndex((n: any) => n.name === node.name)
  if (idx >= 0) list.splice(idx, 1)
}
</script>

<template>
  <div class="container">
    <h1>DNS 测试床监控面板</h1>

    <h2>
      <span>测试床概览</span>
      <button class="btn btn-primary" @click="showCreate = true">创建新节点</button>
    </h2>

    <h2>节点详细配置</h2>
    <div v-for="node in frontendNodes" :key="node.name" class="frontend-card" :data-name="node.name" :data-ip="node.ip" data-type="frontend">
      <div class="frontend-header">{{ node.name }}</div>
      <div class="card-actions">
        <button class="action-btn edit" @click="onEdit($event.currentTarget!.closest('.frontend-card') as HTMLElement)">修改</button>
        <button class="action-btn save" @click="onSave($event.currentTarget!.closest('.frontend-card') as HTMLElement)">保存</button>
        <button class="action-btn cancel" @click="onCancel($event.currentTarget!.closest('.frontend-card') as HTMLElement)">取消</button>
        <button class="action-btn delete" @click="onDelete(node, frontendNodes)">删除</button>
      </div>
      <div class="frontend-body">
        <dl class="param-grid">
          <dt>节点 IP</dt><dd>{{ node.ip }}</dd>
          <dt>软件版本</dt><dd>{{ node.version }}</dd>
          <dt>轮询策略</dt>
          <dd data-param="policy">
            <span class="editable-value">{{ node.params.policy }}</span>
            <input type="text" :value="node.params.policy">
          </dd>
          <dt>后端节点数</dt><dd>{{ node.params.backend_count }}</dd>
        </dl>

        <h3>关联的后端节点 (Bind9)</h3>
        <div class="backends-container">
          <div v-for="backend in node.backends_detailed" :key="backend.name" class="backend-card" :data-name="backend.name" :data-ip="backend.ip" data-type="backend">
            <div class="backend-header">{{ backend.name }}</div>
            <div class="card-actions">
              <button class="action-btn edit" @click="onEdit($event.currentTarget!.closest('.backend-card') as HTMLElement)">修改</button>
              <button class="action-btn save" @click="onSave($event.currentTarget!.closest('.backend-card') as HTMLElement)">保存</button>
              <button class="action-btn cancel" @click="onCancel($event.currentTarget!.closest('.backend-card') as HTMLElement)">取消</button>
              <button class="action-btn delete" @click="onDelete(backend, node.backends_detailed)">删除</button>
            </div>
            <div class="backend-body">
              <dl class="param-grid">
                <dt>节点 IP</dt><dd>{{ backend.ip }}</dd>
                <dt>软件版本</dt><dd>{{ backend.version }}</dd>
                <dt>重发次数</dt>
                <dd data-param="retries">
                  <span class="editable-value">{{ backend.params.retries ?? 'N/A' }}</span>
                  <input type="number" :value="backend.params.retries ?? ''">
                </dd>
                <dt>最大负缓存</dt>
                <dd data-param="max_ncache_ttl">
                  <span class="editable-value">{{ backend.params.max_ncache_ttl ?? 'N/A' }}</span>
                  <input type="number" :value="backend.params.max_ncache_ttl ?? ''">
                </dd>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 创建节点模态框 -->
    <div v-if="showCreate" class="modal" @click.self="showCreate = false">
      <div class="modal-content">
        <span class="close-btn" @click="showCreate = false">×</span>
        <h2>创建新节点</h2>
        <form @submit.prevent="createNode">
          <div class="form-group">
            <label>节点类型</label>
            <select v-model="form.node_type">
              <option value="frontend">前端 (dnsdist)</option>
              <option value="backend">后端 (bind9)</option>
            </select>
          </div>
          <div class="form-group">
            <label>节点名称</label>
            <input v-model="form.name" />
          </div>
          <div class="form-group">
            <label>软件版本</label>
            <input v-model="form.version" />
          </div>
          <div class="form-group">
            <label>IP 地址</label>
            <input v-model="form.ip" />
          </div>

          <div v-if="form.node_type === 'frontend'">
            <div class="form-group">
              <label>轮询策略</label>
              <input v-model="form.policy" />
            </div>
            <div class="form-group">
              <label>后端 IP (逗号分隔)</label>
              <textarea rows="2" v-model="form.backend_ips"></textarea>
            </div>
          </div>

          <div v-else>
            <div class="form-group">
              <label>重发次数</label>
              <input type="number" v-model.number="form.retries" />
            </div>
            <div class="form-group">
              <label>最大负缓存 (秒)</label>
              <input type="number" v-model.number="form.max_ncache_ttl" />
            </div>
          </div>

          <button type="submit" class="btn btn-primary">创建</button>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.container { max-width: 1200px; margin: auto; background: #fff; padding: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
h1, h2 { color: #2c3e50; border-bottom: 2px solid #e0e0e0; padding-bottom: 10px; display: flex; justify-content: space-between; align-items: center; }
.btn { padding: 10px 15px; border: none; color: white; border-radius: 5px; cursor: pointer; }
.btn-primary { background-color: #3498db; }
.frontend-card { border: 1px solid #ddd; border-radius: 8px; margin-bottom: 25px; background-color: #ffffff; }
.frontend-header { background-color: #3498db; color: white; padding: 15px; font-size: 1.1em; font-weight: bold; border-top-left-radius: 7px; border-top-right-radius: 7px; }
.frontend-body { padding: 20px; }
.param-grid { display: grid; grid-template-columns: 200px 1fr; gap: 10px 20px; align-items: center; }
.param-grid dt { font-weight: bold; color: #555; }
.param-grid dd { margin: 0; background-color: #f9f9f9; padding: 5px 8px; border-radius: 4px; font-family: "Courier New", Courier, monospace; }
.param-grid dd input { display: none; width: 90%; padding: 4px; border: 1px solid #ccc; border-radius: 3px; }
.frontend-card.editing .editable-value { display: none; }
.frontend-card.editing dd[data-param] input { display: inline-block; }
.backends-container { display: grid; grid-template-columns: repeat(auto-fit, minmax(350px, 1fr)); gap: 15px; margin-top: 15px; }
.backend-card { border: 1px solid #bdc3c7; border-radius: 6px; }
.backend-header { background-color: #2ecc71; color: white; padding: 10px; font-weight: bold; }
.backend-body { padding: 10px; background-color: #fdfdfd; }
.card-actions { position: absolute; margin-top: -42px; right: 10px; display: flex; gap: 5px; }
.action-btn { background: #fff; border: 1px solid #ccc; border-radius: 4px; padding: 4px 8px; cursor: pointer; font-size: 0.8em; }
.action-btn.delete { background-color: #e74c3c; color: white; border-color: #c0392b; }
.action-btn.edit { background-color: #f39c12; color: white; border-color: #e67e22; }
.action-btn.save { background-color: #2ecc71; color: white; border-color: #27ae60; }
.action-btn.cancel { background-color: #95a5a6; color: white; border-color: #7f8c8d; }

.modal { position: fixed; z-index: 1000; left: 0; top: 0; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background-color: rgba(0,0,0,0.5); }
.modal-content { background-color: #fefefe; padding: 20px; width: 80%; max-width: 500px; border-radius: 8px; }
.close-btn { color: #aaa; float: right; font-size: 28px; font-weight: bold; cursor: pointer; }
.form-group { margin-bottom: 15px; }
.form-group label { display: block; margin-bottom: 5px; font-weight: bold; }
.form-group input, .form-group select, .form-group textarea { width: 95%; padding: 8px; border: 1px solid #ccc; border-radius: 4px; }
</style>


