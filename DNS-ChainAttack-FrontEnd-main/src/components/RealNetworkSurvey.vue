<script setup lang="ts">
import { ref } from 'vue'

type Task = {
  id: number
  name: string
  description: string
  ranges: string[]
  color: string
  createdAt: string
}

const tasks = ref<Task[]>([])
const showDialog = ref(false)

const formName = ref('')
const formDesc = ref('')
const formRanges = ref<string[]>([''])
const formColor = ref('#22c55e')

function openCreate() {
  formName.value = ''
  formDesc.value = ''
  formRanges.value = ['']
  formColor.value = '#22c55e'
  showDialog.value = true
}

function addRange(index: number) {
  formRanges.value.splice(index + 1, 0, '')
}

function removeRange(index: number) {
  if (formRanges.value.length <= 1) return
  formRanges.value.splice(index, 1)
}

function submitTask() {
  const ranges = formRanges.value
    .map(r => r.trim())
    .filter(r => r.length > 0)

  if (!formName.value.trim()) {
    alert('请填写任务名')
    return
  }
  if (ranges.length === 0) {
    alert('请至少填写一条扫描范围 IP')
    return
  }

  const newTask: Task = {
    id: Date.now(),
    name: formName.value.trim(),
    description: formDesc.value.trim(),
    ranges,
    color: formColor.value,
    createdAt: new Date().toLocaleString(),
  }
  tasks.value.unshift(newTask)
  showDialog.value = false
}

const detailTaskId = ref<number | null>(null)
function toggleDetail(id: number) {
  detailTaskId.value = detailTaskId.value === id ? null : id
}

function updateTaskColor(task: Task, color: string) {
  task.color = color
}
</script>

<template>
  <div class="survey">
    <div class="toolbar">
      <button class="primary" @click="openCreate">添加扫描任务</button>
    </div>

    <div v-if="tasks.length === 0" class="empty">暂无任务，点击“添加扫描任务”开始</div>

    <ul class="task-list" v-else>
      <li v-for="t in tasks" :key="t.id" class="task-item">
        <div class="task-head">
          <div class="left">
            <span class="dot" :style="{ background: t.color }"></span>
            <strong class="name">{{ t.name }}</strong>
            <span class="time">{{ t.createdAt }}</span>
          </div>
          <div class="right">
            <input type="color" :value="t.color" @input="updateTaskColor(t, ($event.target as HTMLInputElement).value)" />
            <button class="link" @click="toggleDetail(t.id)">{{ detailTaskId === t.id ? '收起' : '详情' }}</button>
          </div>
        </div>

        <div v-if="detailTaskId === t.id" class="task-detail">
          <p v-if="t.description">描述：{{ t.description }}</p>
          <p v-else class="muted">无描述</p>
          <div>
            <div class="label">扫描范围：</div>
            <ul class="ranges">
              <li v-for="(ip, idx) in t.ranges" :key="idx"><code>{{ ip }}</code></li>
            </ul>
          </div>
        </div>
      </li>
    </ul>

    <div v-if="showDialog" class="dialog-mask" @click.self="showDialog = false">
      <div class="dialog">
        <h3>新增扫描任务</h3>
        <div class="form-row">
          <label>任务名</label>
          <input v-model="formName" placeholder="请输入任务名" />
        </div>
        <div class="form-row">
          <label>任务描述</label>
          <textarea v-model="formDesc" rows="3" placeholder="可选"></textarea>
        </div>
        <div class="form-row">
          <label>扫描范围</label>
          <div class="ranges-editor">
            <div v-for="(r, i) in formRanges" :key="i" class="range-row">
              <input v-model="formRanges[i]" placeholder="例如：192.168.1.1" />
              <button class="small" @click="addRange(i)">添加</button>
              <button class="small" :disabled="formRanges.length<=1" @click="removeRange(i)">删除</button>
            </div>
          </div>
        </div>
        <div class="form-row">
          <label>标记颜色</label>
          <input type="color" v-model="formColor" />
        </div>
        <div class="actions">
          <button @click="showDialog = false">取消</button>
          <button class="primary" @click="submitTask">确定</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.survey {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.toolbar {
  display: flex;
  justify-content: flex-start;
}
.primary {
  background: #3b82f6;
  color: #fff;
  border: none;
  padding: 8px 12px;
  border-radius: 6px;
  cursor: pointer;
}
.primary:hover { background: #2563eb; }

.empty { color: #6b7280; }

.task-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; }
.task-item { border: 1px solid #e5e7eb; border-radius: 8px; }
.task-head { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; }
.task-head .left { display: flex; align-items: center; gap: 8px; }
.task-head .right { display: flex; align-items: center; gap: 10px; }
.dot { width: 10px; height: 10px; border-radius: 9999px; display: inline-block; border: 1px solid #d1d5db; }
.name { font-weight: 600; }
.time { color: #9ca3af; font-size: 12px; }
.link { background: transparent; border: none; color: #2563eb; cursor: pointer; }
.muted { color: #9ca3af; }
.task-detail { padding: 0 12px 12px; display: grid; gap: 8px; }
.label { font-weight: 600; margin-bottom: 4px; }
.ranges { list-style: disc; padding-left: 20px; }

.dialog-mask { position: fixed; inset: 0; background: rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; }
.dialog { width: 560px; max-width: calc(100% - 32px); background: #fff; border-radius: 10px; padding: 16px; display: grid; gap: 12px; }
.form-row { display: grid; gap: 6px; }
.form-row label { font-size: 14px; color: #374151; }
input, textarea { border: 1px solid #d1d5db; border-radius: 6px; padding: 8px 10px; outline: none; }
.range-row { display: flex; gap: 8px; margin-bottom: 8px; }
.small { padding: 6px 8px; }
.actions { display: flex; gap: 8px; justify-content: flex-end; }
</style>



