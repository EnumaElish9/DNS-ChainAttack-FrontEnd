<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import { configService } from '../services/configService'
import { attackDataService, type AttackChainData } from '../services/attackDataService'
import { csvService, type ChainStructure } from '../services/csvService'

type AvailableNode = { id: number; name: string; backends: number; frontendIp?: string; backendIps?: string[]; level?: number }
type CanvasNode = { id: number; name: string; backends: number; x: number; y: number; frontendIp?: string; backendIps?: string[]; sourceAvailableNodeId?: number; level?: number }
type Port = { nodeId: number | 'target'; kind: 'frontend' | 'backend' | 'target'; backendIndex?: number }
type Connection = { from: Port; to: Port }

// 可用节点列表，通过右侧表单新增
const availableNodes = ref<AvailableNode[]>([])

// 配置相关状态
const configLoaded = ref(false)
const targetServerInfo = ref('')
const sendingStatus = ref<'idle' | 'sending' | 'success' | 'error'>('idle')
const lastSendResult = ref('')

// CSV导入导出相关状态
const csvImportStatus = ref<'idle' | 'importing' | 'success' | 'error'>('idle')
const csvExportStatus = ref<'idle' | 'exporting' | 'success' | 'error'>('idle')
const lastCsvMessage = ref('')

// 攻击效果展示窗口状态
const showAttackEffectWindow = ref(false)
const attackEffectData = ref({
  dnsRequestRate: {
    data: [
      { time: '00:00', rate: 0 },
      { time: '00:05', rate: 120 },
      { time: '00:10', rate: 350 },
      { time: '00:15', rate: 680 },
      { time: '00:20', rate: 920 },
      { time: '00:25', rate: 1150 },
      { time: '00:30', rate: 1300 },
      { time: '00:35', rate: 1450 },
      { time: '00:40', rate: 1600 },
      { time: '00:45', rate: 1750 },
      { time: '00:50', rate: 1900 },
      { time: '00:55', rate: 2050 }
    ],
    maxRate: 2500
  },
  attackStats: {
    totalRequests: 125000,
    successRate: 98.5,
    averageLatency: 45,
    peakRate: 2050,
    duration: '00:55:30',
    affectedNodes: 8
  },
  sshLogs: [] as string[]
})

// SSH日志SSE连接相关
const sshEventSource = ref<EventSource | null>(null)
const sshConnectionStatus = ref<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected')
const sshReconnectAttempts = ref(0)
const maxReconnectAttempts = 5
const reconnectDelay = 3000 // 3秒

// 弹出窗口状态
const showModal = ref(false)
const modalNodeName = ref('')
const modalNodeBackends = ref(2)
const modalNodeLevel = ref(1)
const modalFrontendIp = ref('')
const modalBackendIps = ref<string[]>([])
const editingNodeId = ref<number | null>(null) // 正在编辑的节点ID

let nextAvailId = 1
let nextCanvasId = 1

function addAvailableNode() {
  // 打开弹出窗口进行完整配置
  modalNodeName.value = ''
  modalNodeBackends.value = 2
  modalNodeLevel.value = 1
  modalFrontendIp.value = ''
  modalBackendIps.value = Array(2).fill('')
  editingNodeId.value = null
  showModal.value = true
}

// 确认添加/编辑节点（从弹出窗口）
function confirmAddNode() {
  const name = modalNodeName.value.trim()
  const n = Math.max(1, Math.min(8, Number(modalNodeBackends.value) || 1))
  const level = Math.max(1, Number(modalNodeLevel.value) || 1)
  const frontendIp = modalFrontendIp.value.trim()
  const backendIps = modalBackendIps.value.map(ip => ip.trim()).filter(ip => ip !== '')
  
  if (!name) {
    alert('请输入节点名称')
    return
  }
  
  if (!frontendIp) {
    alert('请输入前端IP地址')
    return
  }
  
  if (backendIps.length !== n) {
    alert('请输入所有后端IP地址')
    return
  }
  
  if (editingNodeId.value !== null) {
    // 编辑现有节点
    const nodeIndex = availableNodes.value.findIndex(n => n.id === editingNodeId.value)
    if (nodeIndex >= 0) {
      const oldNode = availableNodes.value[nodeIndex]
      const updatedNode = {
        id: editingNodeId.value,
        name: name,
        backends: n,
        level: level,
        frontendIp: frontendIp,
        backendIps: backendIps
      }
      
      // 更新可用节点列表
      availableNodes.value[nodeIndex] = updatedNode
      
      // 同步更新画布中的对应节点
      syncCanvasNodesWithAvailableNode(oldNode, updatedNode)
    }
    editingNodeId.value = null
  } else {
    // 添加新节点
    availableNodes.value.push({
      id: nextAvailId++,
      name: name,
      backends: n,
      level: level,
      frontendIp: frontendIp,
      backendIps: backendIps
    })
  }
  
  // 重置表单和关闭弹窗
  modalNodeName.value = ''
  modalNodeBackends.value = 2
  modalNodeLevel.value = 1
  modalFrontendIp.value = ''
  modalBackendIps.value = Array(2).fill('')
  showModal.value = false
}

// 取消添加/编辑节点
function cancelAddNode() {
  editingNodeId.value = null
  showModal.value = false
}

// 监听后端数量变化，动态调整后端IP输入框
watch(modalNodeBackends, (newCount) => {
  const currentCount = modalBackendIps.value.length
  const n = Math.max(1, Math.min(8, Number(newCount) || 1))
  
  if (n > currentCount) {
    // 增加后端IP输入框
    for (let i = currentCount; i < n; i++) {
      modalBackendIps.value.push('')
    }
  } else if (n < currentCount) {
    // 减少后端IP输入框
    modalBackendIps.value = modalBackendIps.value.slice(0, n)
  }
})

// 编辑可用节点
function editAvailableNode(node: AvailableNode) {
  editingNodeId.value = node.id
  modalNodeName.value = node.name
  modalNodeBackends.value = node.backends
  modalNodeLevel.value = node.level || 1
  modalFrontendIp.value = node.frontendIp || ''
  modalBackendIps.value = node.backendIps ? [...node.backendIps] : Array(node.backends).fill('')
  showModal.value = true
}

// 删除可用节点
function deleteAvailableNode(nodeId: number) {
  if (confirm('确定要删除这个节点吗？')) {
    const index = availableNodes.value.findIndex(n => n.id === nodeId)
    if (index >= 0) {
      availableNodes.value.splice(index, 1)
    }
  }
}

// 自动编排节点
function autoArrangeNodes() {
  if (availableNodes.value.length === 0) {
    alert('没有可用的节点进行编排')
    return
  }
  
  // 获取尚未加入画布的节点
  const unusedNodes = availableNodes.value.filter(availableNode => {
    return !canvasNodes.value.some(canvasNode => 
      canvasNode.sourceAvailableNodeId === availableNode.id
    )
  })
  
  if (unusedNodes.length === 0) {
    alert('所有节点都已添加到画布中')
    return
  }
  
  // 按层级排序
  const sortedNodes = unusedNodes.sort((a, b) => (a.level || 1) - (b.level || 1))
  
  // 计算每层的节点数量
  const levelCounts = new Map<number, number>()
  sortedNodes.forEach(node => {
    const level = node.level || 1
    levelCounts.set(level, (levelCounts.get(level) || 0) + 1)
  })
  
  // 计算每层的起始位置
  const levelPositions = new Map<number, number>()
  let currentX = 12
  const maxLevel = Math.max(...Array.from(levelCounts.keys()))
  
  for (let level = 1; level <= maxLevel; level++) {
    levelPositions.set(level, currentX)
    const nodeCount = levelCounts.get(level) || 0
    if (nodeCount > 0) {
      currentX += NODE_WIDTH + 24 // 节点宽度 + 间距
    }
  }
  
  // 为每个层级计算Y位置
  const levelYCounters = new Map<number, number>()
  
  // 添加节点到画布
  sortedNodes.forEach(node => {
    const level = node.level || 1
    const x = levelPositions.get(level) || 12
    const yCount = levelYCounters.get(level) || 0
    const y = 12 + yCount * (nodeHeight(node.backends) + 24) // 节点高度 + 间距
    
    canvasNodes.value.push({
      id: nextCanvasId++,
      name: node.name,
      backends: node.backends,
      frontendIp: node.frontendIp,
      backendIps: node.backendIps,
      sourceAvailableNodeId: node.id,
      x: x,
      y: y
    })
    
    levelYCounters.set(level, yCount + 1)
  })
  
  alert(`已自动编排 ${sortedNodes.length} 个节点到画布中`)
}

// 同步画布节点与可用节点的信息
function syncCanvasNodesWithAvailableNode(oldNode: AvailableNode, updatedNode: AvailableNode) {
  // 查找画布中所有基于此可用节点创建的节点
  const canvasNodesToUpdate = canvasNodes.value.filter(canvasNode => {
    // 优先使用sourceAvailableNodeId进行匹配，如果没有则使用原有的匹配方式
    if (canvasNode.sourceAvailableNodeId !== undefined) {
      return canvasNode.sourceAvailableNodeId === updatedNode.id
    } else {
      // 兼容旧的匹配方式（用于已存在的画布节点）
      return canvasNode.name === oldNode.name && 
             canvasNode.backends === oldNode.backends &&
             canvasNode.frontendIp === oldNode.frontendIp
    }
  })
  
  // 更新匹配的画布节点
  canvasNodesToUpdate.forEach(canvasNode => {
    canvasNode.name = updatedNode.name
    canvasNode.backends = updatedNode.backends
    canvasNode.frontendIp = updatedNode.frontendIp
    canvasNode.backendIps = updatedNode.backendIps ? [...updatedNode.backendIps] : undefined
    canvasNode.sourceAvailableNodeId = updatedNode.id // 确保ID关联正确
    
    // 如果后端数量发生变化，需要处理连接
    if (oldNode.backends !== updatedNode.backends) {
      handleBackendCountChange(canvasNode, oldNode.backends, updatedNode.backends)
    }
  })
}

// 处理后端数量变化时的连接调整
function handleBackendCountChange(canvasNode: CanvasNode, oldBackendCount: number, newBackendCount: number) {
  if (newBackendCount < oldBackendCount) {
    // 后端数量减少，移除多余的连接
    connections.value = connections.value.filter(conn => {
      if (conn.from.nodeId === canvasNode.id && conn.from.kind === 'backend') {
        const backendIndex = conn.from.backendIndex ?? 0
        return backendIndex < newBackendCount
      }
      return true
    })
  }
  // 如果后端数量增加，不需要特殊处理，新的后端端口会自动显示
}

const canvasRef = ref<HTMLDivElement | null>(null)
const canvasNodes = ref<CanvasNode[]>([])
const connections = ref<Connection[]>([])
const canvasWidth = ref(800)
const canvasHeight = ref(520)

// 攻击目标
const attackTarget = reactive({
  ip: '',
  port: 80,
  x: 0,
  y: 0
})

// 攻击目标尺寸常量
const TARGET_SIZE = 60
const TARGET_MARGIN = 20

// 更新攻击目标位置
function updateTargetPosition() {
  attackTarget.x = canvasWidth.value - TARGET_SIZE - TARGET_MARGIN
  attackTarget.y = canvasHeight.value - TARGET_SIZE - TARGET_MARGIN - 30 // 为IP输入框留出空间
}

// 监听画布尺寸变化，更新攻击目标位置
watch([canvasWidth, canvasHeight], updateTargetPosition, { immediate: true })

// 状态持久化相关
const STORAGE_KEY = 'topology-designer-state'

// 保存状态到localStorage
function saveState() {
  const state = {
    availableNodes: availableNodes.value,
    canvasNodes: canvasNodes.value,
    connections: connections.value,
    attackTarget: {
      ip: attackTarget.ip,
      x: attackTarget.x,
      y: attackTarget.y
    },
    canvasWidth: canvasWidth.value,
    canvasHeight: canvasHeight.value,
    nextAvailId: nextAvailId,
    nextCanvasId: nextCanvasId
  }
  
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    console.log('状态已保存到localStorage')
  } catch (error) {
    console.error('保存状态失败:', error)
  }
}

// 从localStorage恢复状态
function loadState() {
  try {
    const savedState = localStorage.getItem(STORAGE_KEY)
    if (!savedState) return false
    
    const state = JSON.parse(savedState)
    
    // 恢复数据
    availableNodes.value = state.availableNodes || []
    canvasNodes.value = state.canvasNodes || []
    connections.value = state.connections || []
    
    if (state.attackTarget) {
      attackTarget.ip = state.attackTarget.ip || ''
      attackTarget.x = state.attackTarget.x || 0
      attackTarget.y = state.attackTarget.y || 0
    }
    
    if (state.canvasWidth) canvasWidth.value = state.canvasWidth
    if (state.canvasHeight) canvasHeight.value = state.canvasHeight
    if (state.nextAvailId) nextAvailId = state.nextAvailId
    if (state.nextCanvasId) nextCanvasId = state.nextCanvasId
    
    console.log('状态已从localStorage恢复')
    return true
  } catch (error) {
    console.error('恢复状态失败:', error)
    return false
  }
}

// 清空所有状态
function clearState() {
  if (confirm('确定要清空所有拓扑结构吗？此操作不可撤销。')) {
    availableNodes.value = []
    canvasNodes.value = []
    connections.value = []
    attackTarget.ip = ''
    canvasWidth.value = 800
    canvasHeight.value = 520
    nextAvailId = 1
    nextCanvasId = 1
    updateTargetPosition()
    
    // 清除localStorage
    localStorage.removeItem(STORAGE_KEY)
    console.log('所有状态已清空')
  }
}

// 点击右侧列表添加到画布（自动排布）
function addNodeToCanvas(base: AvailableNode) {
  if (!canvasRef.value) return
  const rect = canvasRef.value.getBoundingClientRect()
  const idx = canvasNodes.value.length
  const gap = 24
  // 更稳健的宽高兜底，避免出现极小宽度（如 1.33px）导致节点被限制在不可见区域
  const effWidthRaw = Math.max(rect.width, canvasRef.value.clientWidth || 0, canvasRef.value.offsetWidth || 0)
  const effHeightRaw = Math.max(rect.height, canvasRef.value.clientHeight || 0, canvasRef.value.offsetHeight || 0)
  const effWidth = Math.max(effWidthRaw, NODE_WIDTH + 100) // 至少为节点宽度+余量
  const effHeight = Math.max(effHeightRaw, 400) // 至少 400px 高
  const rowWidth = Math.max(1, Math.floor((effWidth - 24) / (NODE_WIDTH + gap)))
  const row = Math.floor(idx / rowWidth)
  const col = idx % rowWidth
  const x = 12 + col * (NODE_WIDTH + gap)
  const y = 12 + row * (NODE_HEADER + NODE_PADDING + base.backends * BACKEND_ROW + NODE_PADDING + gap)
  canvasNodes.value.push({ 
    id: nextCanvasId++, 
    name: base.name, 
    backends: base.backends, 
    frontendIp: base.frontendIp,
    backendIps: base.backendIps,
    sourceAvailableNodeId: base.id,
    x: Math.max(0, Math.min(x, effWidth - NODE_WIDTH - 12)), 
    y: Math.max(0, Math.min(y, effHeight - nodeHeight(base.backends) - 12)) 
  })
  // 调试日志：确认添加行为与坐标
  console.log('[TopologyDesigner] addNodeToCanvas', { name: base.name, backends: base.backends, effWidth, effHeight, rectWidth: rect.width, cw: canvasRef.value.clientWidth, ow: canvasRef.value.offsetWidth })
}

// 画布节点拖动
const dragging = reactive<{ nodeId: number | null; offsetX: number; offsetY: number }>({ nodeId: null, offsetX: 0, offsetY: 0 })
function onNodeMouseDown(e: MouseEvent, node: CanvasNode) {
  if (e.button !== 0) return
  const target = e.currentTarget as HTMLElement
  const rect = target.getBoundingClientRect()
  dragging.nodeId = node.id
  dragging.offsetX = e.clientX - rect.left
  dragging.offsetY = e.clientY - rect.top
  window.addEventListener('mousemove', onWindowMouseMove)
  window.addEventListener('mouseup', onWindowMouseUp, { once: true })
}
function onWindowMouseMove(e: MouseEvent) {
  if (!canvasRef.value || !dragging.nodeId) return
  const rect = canvasRef.value.getBoundingClientRect()
  const node = canvasNodes.value.find(n => n.id === dragging.nodeId)
  if (!node) return
  const nx = e.clientX - rect.left - dragging.offsetX
  const ny = e.clientY - rect.top - dragging.offsetY
  node.x = Math.max(0, Math.min(rect.width - NODE_WIDTH, nx))
  node.y = Math.max(0, Math.min(rect.height - nodeHeight(node.backends), ny))
}
function onWindowMouseUp() {
  dragging.nodeId = null
  window.removeEventListener('mousemove', onWindowMouseMove)
}

// 连线相关
const NODE_WIDTH = 180
const NODE_HEADER = 40 // 更新为实际头部高度（min-height: 32px + padding）
const BACKEND_ROW = 26
const BACKEND_GAP = 6 // 与 .backends { gap: 6px } 保持一致
const NODE_PADDING = 8
// 前端端口在节点内的位置（与样式保持一致，便于连线落在圆点中心）
const FRONT_PORT_OFFSET_X = 13 // left 8px + 半径 5px
const FRONT_PORT_OFFSET_Y = 16 // top 11px + 半径 5px（与CSS保持一致）
// 后端端口在节点内的位置（与样式保持一致）
const BACK_PORT_OFFSET_X = NODE_WIDTH - 13 // right 8px + 半径 5px

function nodeHeight(backends: number) {
  return NODE_HEADER + NODE_PADDING + backends * BACKEND_ROW + NODE_PADDING
}
function portPoint(node: CanvasNode | null, port: Port) {
  if (port.kind === 'target') {
    // 攻击目标的中心点
    return { x: attackTarget.x + TARGET_SIZE / 2, y: attackTarget.y + TARGET_SIZE / 2 }
  }
  
  if (!node) return { x: 0, y: 0 }
  
  const x = node.x
  const y = node.y
  if (port.kind === 'frontend') {
    return { x: x + FRONT_PORT_OFFSET_X, y: y + FRONT_PORT_OFFSET_Y }
  } else {
    const idx = port.backendIndex ?? 0
    // 计算后端行的中心位置，与CSS的top: 50%保持一致
    const rowTop = NODE_HEADER + NODE_PADDING + idx * (BACKEND_ROW + BACKEND_GAP)
    const offsetY = rowTop + BACKEND_ROW / 2
    return { x: x + BACK_PORT_OFFSET_X, y: y + offsetY }
  }
}

const linkingFrom = ref<Port | null>(null)
const linkingCursor = reactive<{ x: number; y: number }>({ x: 0, y: 0 })
function beginLinkFrom(port: Port, e: MouseEvent) {
  e.stopPropagation()
  // 仅允许从后端端口发起连线
  if (port.kind !== 'backend') return
  linkingFrom.value = port
  window.addEventListener('mousemove', onLinkMouseMove)
  window.addEventListener('mouseup', cancelLink)
}
function onLinkMouseMove(e: MouseEvent) { linkingCursor.x = e.clientX; linkingCursor.y = e.clientY }
function finishLinkTo(target: Port, e: MouseEvent) {
  e.stopPropagation()
  if (!linkingFrom.value) return
  // 允许连接到"前端"端口或"攻击目标"，且不可连接同一节点
  if (target.kind !== 'frontend' && target.kind !== 'target') return
  if (linkingFrom.value.nodeId !== target.nodeId) {
    connections.value.push({ from: linkingFrom.value, to: target })
  }
  cancelLink()
}
function cancelLink() {
  linkingFrom.value = null
  window.removeEventListener('mousemove', onLinkMouseMove)
  window.removeEventListener('mouseup', cancelLink)
}

const tempLine = computed(() => {
  if (!linkingFrom.value || !canvasRef.value) return null
  const fromNode = linkingFrom.value.nodeId === 'target' ? null : canvasNodes.value.find(n => n.id === linkingFrom.value!.nodeId) || null
  const { x: fx, y: fy } = portPoint(fromNode, linkingFrom.value)
  const rect = canvasRef.value.getBoundingClientRect()
  return { x1: fx, y1: fy, x2: linkingCursor.x - rect.left, y2: linkingCursor.y - rect.top }
})

// 右键删除节点
function onNodeContextMenu(e: MouseEvent, node: CanvasNode) {
  e.preventDefault()
  const id = node.id
  const idx = canvasNodes.value.findIndex(n => n.id === id)
  if (idx >= 0) canvasNodes.value.splice(idx, 1)
  connections.value = connections.value.filter(c => c.from.nodeId !== id && c.to.nodeId !== id)
}

// 画布尺寸拖拽调整
const resizing = reactive({ active: false, startX: 0, startY: 0, startW: 0, startH: 0 })
function startResize(e: MouseEvent) {
  e.preventDefault()
  resizing.active = true
  resizing.startX = e.clientX
  resizing.startY = e.clientY
  resizing.startW = canvasWidth.value
  resizing.startH = canvasHeight.value
  window.addEventListener('mousemove', onResizing)
  window.addEventListener('mouseup', stopResize, { once: true })
}
function onResizing(e: MouseEvent) {
  if (!resizing.active) return
  const dx = e.clientX - resizing.startX
  const dy = e.clientY - resizing.startY
  // 同时支持向右和向下拖拽，宽度无上限
  canvasWidth.value = Math.max(400, resizing.startW + dx)
  canvasHeight.value = Math.max(300, resizing.startH + dy)
}
function stopResize() {
  resizing.active = false
  window.removeEventListener('mousemove', onResizing)
}

// 自动保存机制
let saveTimer: number | null = null

function autoSave() {
  if (saveTimer) {
    clearTimeout(saveTimer)
  }
  saveTimer = setTimeout(() => {
    saveState()
    saveTimer = null
  }, 1000) // 1秒后保存，避免频繁保存
}

// 监听状态变化，触发自动保存
watch([availableNodes, canvasNodes, connections, attackTarget, canvasWidth, canvasHeight], autoSave, { deep: true })

// 组件挂载时恢复状态
onMounted(async () => {
  const restored = loadState()
  if (restored) {
    // 如果恢复了状态，需要重新计算攻击目标位置
    updateTargetPosition()
  }
  
  // 加载配置文件
  await loadConfiguration()
})

// 组件卸载时清理定时器和SSE连接
onUnmounted(() => {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  
  // 断开SSE连接
  disconnectSSE()
})

// 加载配置文件
async function loadConfiguration() {
  try {
    const config = await configService.getConfig()
    targetServerInfo.value = `${config.attackChain.protocol}://${config.attackChain.targetHost}:${config.attackChain.targetPort}`
    configLoaded.value = true
    console.log('配置加载成功:', config)
  } catch (error) {
    console.error('配置加载失败:', error)
    targetServerInfo.value = '配置加载失败'
  }
}

// 测试连接
async function testConnection() {
  if (!configLoaded.value) {
    alert('配置尚未加载完成')
    return
  }
  
  let config, baseUrl, testUrl
  
  try {
    config = await configService.getAttackChainConfig()
    baseUrl = await configService.getTargetUrl()
    // 使用代理路径避免CORS问题
    testUrl = config.endpoints.sendAttackData
    
    console.log('测试连接到:', testUrl)
    
    // 发送测试数据（使用CSV格式）
    const testCsvData = `parent_drs_in_ip,parent_drs_backend_ip,child_drs_in_ips
192.168.1.1,192.168.1.2,"192.168.1.3"
test_connection,test_backend,"test_target"`
    
    // 创建超时控制器
    const controller = new AbortController()
    const timeoutId = setTimeout(() => {
      console.log('连接测试超时，正在中止请求...')
      controller.abort()
    }, config.timeout)
    
    const response = await fetch(testUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Accept': 'text/plain'
      },
      body: testCsvData,
      signal: controller.signal
    })
    
    // 清除超时定时器
    clearTimeout(timeoutId)
    
    if (response.ok) {
      const responseText = await response.text()
      alert(`连接测试成功！\n服务器: ${baseUrl}\n状态: ${response.status}\n响应: ${responseText}`)
    } else {
      const errorText = await response.text()
      alert(`连接测试失败！\n服务器: ${baseUrl}\n状态: ${response.status}\n错误: ${errorText}`)
    }
  } catch (error) {
    console.error('连接测试失败:', error)
    if (error instanceof Error && error.name === 'AbortError') {
      alert(`连接测试超时！\n超时时间: ${config?.timeout || 10000}ms\n请检查:\n1. 服务器是否运行在 ${testUrl || '未知地址'}\n2. 网络连接是否正常\n3. 防火墙设置`)
    } else if (error instanceof Error && error.name === 'TypeError' && error.message.includes('fetch')) {
      alert(`网络连接失败！\n服务器: ${testUrl || '未知地址'}\n可能原因:\n1. 服务器未启动\n2. 网络不通\n3. CORS问题\n错误: ${error.message}`)
    } else {
      alert(`连接测试失败！\n服务器: ${testUrl || '未知地址'}\n错误: ${error instanceof Error ? error.message : '未知错误'}`)
    }
  }
}

// 导出链结构为CSV
function exportChainStructure() {
  try {
    csvExportStatus.value = 'exporting'
    
    // 构建链结构数据
    const chainStructure: ChainStructure = {
      nodes: canvasNodes.value.map(node => ({
        id: node.id,
        name: node.name,
        backends: node.backends,
        frontendIp: node.frontendIp,
        backendIps: node.backendIps,
        level: node.level,
        x: node.x,
        y: node.y
      })),
      connections: connections.value,
      attackTarget: attackTarget.ip ? {
        ip: attackTarget.ip,
        port: attackTarget.port || 80,
        x: attackTarget.x || 0,
        y: attackTarget.y || 0
      } : undefined
    }
    
    // 导出CSV文件
    csvService.exportChainStructure(chainStructure)
    
    csvExportStatus.value = 'success'
    lastCsvMessage.value = '链结构已成功导出为CSV文件'
    alert('链结构已成功导出为CSV文件！')
    
  } catch (error) {
    console.error('导出链结构失败:', error)
    csvExportStatus.value = 'error'
    lastCsvMessage.value = `导出失败: ${error instanceof Error ? error.message : '未知错误'}`
    alert(`导出失败: ${error instanceof Error ? error.message : '未知错误'}`)
  }
}

// 导入链结构从CSV文件
function importChainStructure() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.csv'
  input.onchange = async (event) => {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) return
    
    try {
      csvImportStatus.value = 'importing'
      
      // 导入CSV文件
      const chainStructure = await csvService.importChainStructure(file)
      
      // 验证数据
      if (!chainStructure.nodes || chainStructure.nodes.length === 0) {
        throw new Error('CSV文件中没有找到有效的节点数据')
      }
      
      // 清空当前画布
      canvasNodes.value = []
      connections.value = []
      
      // 导入节点
      let maxId = 0
      chainStructure.nodes.forEach(nodeData => {
        const node: CanvasNode = {
          id: nodeData.id,
          name: nodeData.name,
          backends: nodeData.backends,
          x: nodeData.x || 0,
          y: nodeData.y || 0,
          frontendIp: nodeData.frontendIp,
          backendIps: nodeData.backendIps,
          sourceAvailableNodeId: undefined
        }
        canvasNodes.value.push(node)
        maxId = Math.max(maxId, node.id)
      })
      
      // 导入连接
      if (chainStructure.connections) {
        connections.value = chainStructure.connections
      }
      
      // 导入攻击目标
      if (chainStructure.attackTarget) {
        attackTarget.ip = chainStructure.attackTarget.ip
        attackTarget.port = chainStructure.attackTarget.port
        attackTarget.x = chainStructure.attackTarget.x || 0
        attackTarget.y = chainStructure.attackTarget.y || 0
        updateTargetPosition()
      }
      
      // 更新ID计数器
      nextCanvasId = maxId + 1
      
      csvImportStatus.value = 'success'
      lastCsvMessage.value = `成功导入 ${chainStructure.nodes.length} 个节点和 ${chainStructure.connections.length} 个连接`
      alert(`成功导入链结构！\n节点: ${chainStructure.nodes.length} 个\n连接: ${chainStructure.connections.length} 个`)
      
    } catch (error) {
      console.error('导入链结构失败:', error)
      csvImportStatus.value = 'error'
      lastCsvMessage.value = `导入失败: ${error instanceof Error ? error.message : '未知错误'}`
      alert(`导入失败: ${error instanceof Error ? error.message : '未知错误'}`)
    }
  }
  
  input.click()
}

// 显示攻击效果展示窗口
function showAttackEffect() {
  if (!attackTarget.ip.trim()) {
    alert('请先设置攻击目标IP地址')
    return
  }
  showAttackEffectWindow.value = true
  
  // 启动SSH日志自动刷新
  startSSHLogAutoRefresh()
}

// 关闭攻击效果展示窗口
function closeAttackEffectWindow() {
  showAttackEffectWindow.value = false
  
  // 停止SSH日志自动刷新
  stopSSHLogAutoRefresh()
}


// 生成DNS请求速率曲线图路径
function getRateChartPath() {
  const data = attackEffectData.value.dnsRequestRate.data
  const maxRate = attackEffectData.value.dnsRequestRate.maxRate
  const width = 300
  const height = 150
  const startX = 50
  const startY = 170
  
  let path = ''
  data.forEach((point, index) => {
    const x = startX + (index * width / (data.length - 1))
    const y = startY - (point.rate / maxRate * height)
    
    if (index === 0) {
      path += `M ${x} ${y}`
    } else {
      path += ` L ${x} ${y}`
    }
  })
  
  return path
}


// 建立SSE连接
async function connectSSE() {
  if (sshEventSource.value) {
    console.log('SSE连接已存在，先关闭现有连接')
    disconnectSSE()
  }
  
  sshConnectionStatus.value = 'connecting'
  console.log('正在建立SSE连接...')
  attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 正在建立SSE连接...`)
  
  try {
    // 建立SSE连接到代理路径（通过Vite代理避免CORS问题）
    const sseUrl = '/api/victim-logs'
    console.log('正在连接到SSE服务器:', sseUrl)
    attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 正在连接到 ${sseUrl}`)
    
    // 先测试代理连接
    try {
      console.log('测试代理连接...')
      attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 测试代理连接...`)
      
      const testResponse = await fetch(sseUrl, { 
        method: 'GET',
        headers: {
          'Accept': 'text/event-stream'
        }
      })
      console.log('代理测试响应:', testResponse)
      attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 代理测试成功，状态: ${testResponse.status}`)
    } catch (testError) {
      console.error('代理测试失败:', testError)
      const errorMessage = testError instanceof Error ? testError.message : '未知错误'
      attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 代理测试失败: ${errorMessage}`)
      attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 继续尝试SSE连接`)
    }
    
    sshEventSource.value = new EventSource(sseUrl)
    
    // 设置连接超时
    const connectionTimeout = setTimeout(() => {
      if (sshConnectionStatus.value === 'connecting') {
        console.error('SSE连接超时')
        attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: SSE连接超时`)
        disconnectSSE()
        sshConnectionStatus.value = 'error'
        
        // 触发重连
        if (sshReconnectAttempts.value < maxReconnectAttempts) {
          sshReconnectAttempts.value++
          setTimeout(() => {
            connectSSE()
          }, reconnectDelay)
        }
      }
    }, 10000) // 10秒超时
    
    // 连接成功
    sshEventSource.value.onopen = () => {
      clearTimeout(connectionTimeout)
      console.log('SSE连接已建立')
      console.log('EventSource状态:', {
        readyState: sshEventSource.value?.readyState,
        url: sshEventSource.value?.url
      })
      sshConnectionStatus.value = 'connected'
      sshReconnectAttempts.value = 0
      attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: SSE连接已建立`)
    }
    
    // 接收消息
    sshEventSource.value.onmessage = (event) => {
      try {
        const logData = JSON.parse(event.data)
        
        // 根据消息类型处理不同的日志
        let logMessage = ''
        
        if (logData.type === 'connected') {
          // 连接确认消息
          logMessage = `[${new Date().toLocaleTimeString()}] system: ${logData.message}`
        } else if (logData.type === 'victim_log') {
          // DNS查询日志消息
          const time = logData.timestamp !== 'N/A' ? 
            new Date(logData.timestamp).toLocaleTimeString() : 
            'N/A'
          logMessage = `[${time}] ${logData.source}: ${logData.message}`
        } else {
          // 其他类型的消息
          const time = logData.timestamp ? 
            new Date(logData.timestamp).toLocaleTimeString() : 
            new Date().toLocaleTimeString()
          logMessage = `[${time}] ${logData.source || 'system'}: ${logData.message}`
        }
        
        // 添加新日志
        attackEffectData.value.sshLogs.push(logMessage)
        
        // 限制日志条数，保持最新的50条
        if (attackEffectData.value.sshLogs.length > 50) {
          attackEffectData.value.sshLogs = attackEffectData.value.sshLogs.slice(-50)
        }
        
        // 滚动到底部
        setTimeout(() => {
          const container = document.querySelector('.ssh-logs')
          if (container) {
            container.scrollTop = container.scrollHeight
          }
        }, 100)
      } catch (parseError) {
        console.error('解析SSE消息失败:', parseError)
        attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 解析日志消息失败`)
      }
    }
    
    // 连接错误
    sshEventSource.value.onerror = (error: Event) => {
      clearTimeout(connectionTimeout)
      console.error('SSE连接错误:', error)
      console.error('EventSource状态:', {
        readyState: sshEventSource.value?.readyState,
        url: sshEventSource.value?.url,
        withCredentials: sshEventSource.value?.withCredentials
      })
      
      // 根据readyState判断错误类型
      let errorMessage = 'SSE连接错误'
      if (sshEventSource.value?.readyState === 2) {
        errorMessage = 'SSE连接已关闭 - 可能是CORS问题或网络错误'
      } else if (sshEventSource.value?.readyState === 0) {
        errorMessage = 'SSE连接正在建立 - 连接被阻止'
      } else if (sshEventSource.value?.readyState === 1) {
        errorMessage = 'SSE连接已建立但出现错误'
      }
      
      sshConnectionStatus.value = 'error'
      attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: ${errorMessage}`)
      attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 请检查浏览器控制台的CORS错误信息`)
      
      // 自动重连
      if (sshReconnectAttempts.value < maxReconnectAttempts) {
        sshReconnectAttempts.value++
        console.log(`SSE连接失败，${reconnectDelay/1000}秒后进行第${sshReconnectAttempts.value}次重连...`)
        attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 正在尝试第${sshReconnectAttempts.value}次重连...`)
        
        setTimeout(() => {
          connectSSE()
        }, reconnectDelay)
      } else {
        console.error('SSE重连次数已达上限，停止重连')
        attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: SSE重连次数已达上限，停止重连`)
        attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 建议检查CORS设置或使用代理服务器`)
      }
    }
    
  } catch (error) {
    console.error('建立SSE连接失败:', error)
    sshConnectionStatus.value = 'error'
    const errorMessage = error instanceof Error ? error.message : '未知错误'
    attackEffectData.value.sshLogs.push(`[${new Date().toLocaleTimeString()}] system: 建立SSE连接失败 - ${errorMessage}`)
  }
}

// 断开SSE连接
function disconnectSSE() {
  if (sshEventSource.value) {
    console.log('正在断开SSE连接...')
    sshEventSource.value.close()
    sshEventSource.value = null
    sshConnectionStatus.value = 'disconnected'
  }
}

// 刷新SSH日志（现在通过SSE自动接收，此函数主要用于手动刷新连接）
async function refreshSSHLogs() {
  if (sshConnectionStatus.value === 'connected') {
    console.log('SSE连接正常，无需手动刷新')
    return
  }
  
  console.log('手动刷新SSH日志连接...')
  await connectSSE()
}

// 清空SSH日志
function clearSSHLogs() {
  attackEffectData.value.sshLogs = []
}

// 启动SSH日志SSE连接
async function startSSHLogAutoRefresh() {
  console.log('启动SSH日志SSE连接...')
  await connectSSE()
}

// 停止SSH日志SSE连接
function stopSSHLogAutoRefresh() {
  console.log('停止SSH日志SSE连接...')
  disconnectSSE()
}

// 生成攻击链
async function generateAttackChain() {
  // 检查是否有节点和连接
  if (canvasNodes.value.length === 0) {
    alert('请先添加节点到画布')
    return
  }
  
  if (connections.value.length === 0) {
    alert('请先建立节点之间的连接')
    return
  }
  
  // 检查是否设置了攻击目标IP
  if (!attackTarget.ip.trim()) {
    alert('请设置攻击目标IP地址')
    return
  }
  
  // 检查配置是否已加载
  if (!configLoaded.value) {
    alert('配置尚未加载完成，请稍后再试')
    return
  }
  
  try {
    sendingStatus.value = 'sending'
    
    // 构建攻击链数据
    const attackData: AttackChainData = {
      nodes: canvasNodes.value.map(node => ({
        id: node.id,
        name: node.name,
        backends: node.backends,
        frontendIp: node.frontendIp,
        backendIps: node.backendIps,
        level: node.level
      })),
      connections: connections.value,
      targetNode: {
        ip: attackTarget.ip,
        port: attackTarget.port || 80
      },
      timestamp: new Date().toISOString(),
      attackId: attackDataService.generateAttackId()
    }
    
    // 发送攻击链数据
    const result = await attackDataService.sendAttackChainData(attackData)
    
    if (result.success) {
      sendingStatus.value = 'success'
      lastSendResult.value = `部署成功！攻击ID: ${result.attackId}`
      alert(`攻击链已部署到服务器！\n攻击ID: ${result.attackId}`)
    } else {
      sendingStatus.value = 'error'
      lastSendResult.value = `部署失败: ${result.message}`
      alert(`部署攻击链失败: ${result.message}`)
    }
  } catch (error) {
    console.error('生成攻击链时出错:', error)
    alert('生成攻击链时出错，请检查节点配置')
  }
}

// 开始攻击
async function startAttack() {
  if (!configLoaded.value) {
    alert('配置尚未加载完成')
    return
  }
  
  let config, baseUrl, startAttackUrl
  
  try {
    config = await configService.getAttackChainConfig()
    baseUrl = await configService.getTargetUrl()
    // 使用开始攻击的专用路径
    startAttackUrl = config.endpoints.startAttack
    
    console.log('开始攻击请求到:', startAttackUrl)
    
    // 发送开始攻击指令（使用CSV格式，与部署攻击链相同）
    const startAttackData = `START_ATTACK_COMMAND
timestamp,action,message
${new Date().toISOString()},start_attack,开始执行攻击链攻击`
    
    // 创建超时控制器
    const controller = new AbortController()
    const timeoutId = setTimeout(() => {
      console.log('开始攻击请求超时，正在中止请求...')
      controller.abort()
    }, config.timeout)
    
    const response = await fetch(startAttackUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Accept': 'text/plain'
      },
      body: startAttackData,
      signal: controller.signal
    })
    
    // 清除超时定时器
    clearTimeout(timeoutId)
    
    if (response.ok) {
      const responseText = await response.text()
      alert(`攻击已开始！\n服务器: ${baseUrl}\n状态: ${response.status}\n响应: ${responseText}`)
    } else {
      const errorText = await response.text()
      alert(`开始攻击失败！\n服务器: ${baseUrl}\n状态: ${response.status}\n错误: ${errorText}`)
    }
  } catch (error) {
    console.error('开始攻击失败:', error)
    if (error instanceof Error && error.name === 'AbortError') {
      alert(`开始攻击超时！\n服务器: ${baseUrl}\n请检查网络连接和服务器状态`)
    } else {
      alert(`开始攻击时出错: ${error instanceof Error ? error.message : '未知错误'}\n服务器: ${baseUrl}`)
    }
  }
}



</script>

<template>
  <div class="td-layout">
    <main class="td-canvas" ref="canvasRef" tabindex="0" :style="{ width: canvasWidth + 'px', height: canvasHeight + 'px' }">
      <div v-if="canvasNodes.length === 0" class="empty">空白画布，点击右侧节点添加</div>
      <svg class="lines" :width="'100%'" :height="'100%'">
        <g>
          <line v-for="(c, i) in connections" :key="i"
                :x1="portPoint(c.from.nodeId === 'target' ? null : canvasNodes.find(n=>n.id===c.from.nodeId) || null, c.from).x"
                :y1="portPoint(c.from.nodeId === 'target' ? null : canvasNodes.find(n=>n.id===c.from.nodeId) || null, c.from).y"
                :x2="portPoint(c.to.nodeId === 'target' ? null : canvasNodes.find(n=>n.id===c.to.nodeId) || null, c.to).x"
                :y2="portPoint(c.to.nodeId === 'target' ? null : canvasNodes.find(n=>n.id===c.to.nodeId) || null, c.to).y"
                :stroke="c.to.kind === 'target' ? '#dc2626' : '#64748b'" stroke-width="2" />
          <line v-if="tempLine" :x1="tempLine.x1" :y1="tempLine.y1" :x2="tempLine.x2" :y2="tempLine.y2" stroke="#60a5fa" stroke-width="2" stroke-dasharray="4 4" />
        </g>
      </svg>

      <div v-for="node in canvasNodes" :key="node.id" class="node" :style="{ left: node.x + 'px', top: node.y + 'px', width: NODE_WIDTH + 'px' }"
           @mousedown.stop="onNodeMouseDown($event, node)" @contextmenu="onNodeContextMenu($event, node)">
        <div class="header">
          <div class="node-title">{{ node.name }}</div>
          <div v-if="node.frontendIp" class="ip-info">前端: {{ node.frontendIp }}</div>
        </div>
        <div class="port front front-left" @mousedown.stop="beginLinkFrom({ nodeId: node.id, kind: 'frontend' }, $event)" title="从前端开始连线"></div>
        <ul class="backends">
          <li v-for="(_, idx) in node.backends" :key="idx">
            <div class="backend-content">
              <span class="backend-label">后端 {{ idx + 1 }}</span>
              <span v-if="node.backendIps && node.backendIps[idx]" class="backend-ip">{{ node.backendIps[idx] }}</span>
            </div>
            <div class="port back" @mousedown.stop="beginLinkFrom({ nodeId: node.id, kind: 'backend', backendIndex: idx }, $event)" title="从后端开始连线"></div>
          </li>
        </ul>

        <div class="front-hit" @mouseup.stop="finishLinkTo({ nodeId: node.id, kind: 'frontend' }, $event)"></div>
        <ul class="backs-hit">
          <li v-for="(_, idx) in node.backends" :key="idx"></li>
        </ul>
      </div>

      <!-- 攻击目标 -->
      <div class="attack-target" :style="{ left: attackTarget.x + 'px', top: attackTarget.y + 'px', width: TARGET_SIZE + 'px', height: TARGET_SIZE + 'px' }"
           @mouseup.stop="finishLinkTo({ nodeId: 'target', kind: 'target' }, $event)" 
           @click.stop="showAttackEffect"
           title="攻击目标 - 点击查看攻击效果">
        <!-- 标靶图样 -->
        <svg class="target-icon" :width="TARGET_SIZE" :height="TARGET_SIZE" viewBox="0 0 60 60">
          <circle cx="30" cy="30" r="28" fill="#dc2626" stroke="#991b1b" stroke-width="2"/>
          <circle cx="30" cy="30" r="22" fill="#ffffff" stroke="#dc2626" stroke-width="2"/>
          <circle cx="30" cy="30" r="16" fill="#dc2626" stroke="#991b1b" stroke-width="2"/>
          <circle cx="30" cy="30" r="10" fill="#ffffff" stroke="#dc2626" stroke-width="2"/>
          <circle cx="30" cy="30" r="4" fill="#dc2626"/>
          <line x1="2" y1="30" x2="58" y2="30" stroke="#991b1b" stroke-width="1"/>
          <line x1="30" y1="2" x2="30" y2="58" stroke="#991b1b" stroke-width="1"/>
        </svg>
        <!-- IP输入框 -->
        <input 
          v-model="attackTarget.ip" 
          class="target-ip-input" 
          placeholder="目标IP"
          @click.stop
          @mousedown.stop />
      </div>
      
      <!-- 右下角拖拽手柄 -->
      <div class="resize-handle" @mousedown="startResize" title="拖拽调整画布大小"></div>
    </main>

    <aside class="td-sidebar">
      <h3>可用节点</h3>
      <div class="form">
        <button class="primary" @click="addAvailableNode">新增可用节点</button>
        <button class="auto-arrange-btn" @click="autoArrangeNodes">自动编排</button>
      </div>
      <ul class="palette">
        <li v-for="n in availableNodes" :key="n.id">
          <div class="pal-node">
            <div class="node-info" @click="addNodeToCanvas(n)" title="点击添加到画布">
              <strong>{{ n.name }}</strong>
              <span class="sub">后端 × {{ n.backends }} | 层级 {{ n.level || 1 }}</span>
              <div v-if="n.frontendIp" class="ip-preview">前端: {{ n.frontendIp }}</div>
            </div>
            <div class="node-actions">
              <button class="edit-btn" @click.stop="editAvailableNode(n)" title="编辑节点">✏️</button>
              <button class="delete-btn" @click.stop="deleteAvailableNode(n.id)" title="删除节点">🗑️</button>
            </div>
          </div>
        </li>
      </ul>
      
      <!-- 生成攻击链按钮 -->
      <div class="attack-chain-section">
        <button 
          class="generate-attack-chain-btn" 
          @click="generateAttackChain"
          :disabled="sendingStatus === 'sending' || !configLoaded"
        >
          {{ sendingStatus === 'sending' ? '部署中...' : '部署攻击链' }}
        </button>
        <button 
          class="start-attack-btn" 
          @click="startAttack"
        >
          开始攻击
        </button>
        <button class="test-connection-btn" @click="testConnection" :disabled="!configLoaded">
          测试连接
        </button>
        <div class="server-info">
          <small>数据将发送到: {{ targetServerInfo || '加载配置中...' }}</small>
        </div>
        <div v-if="lastSendResult" class="send-result" :class="sendingStatus">
          <small>{{ lastSendResult }}</small>
        </div>
      </div>
      
      <!-- 状态管理按钮 -->
      <div class="state-management-section">
        <div class="state-buttons">
          <button class="save-btn" @click="saveState" title="手动保存当前状态">
            💾 保存状态
          </button>
          <button class="clear-btn" @click="clearState" title="清空所有拓扑结构">
            🗑️ 清空画布
          </button>
        </div>
        <div class="auto-save-info">
          <small>💡 状态会自动保存，页面切换后自动恢复</small>
        </div>
      </div>
      
      <!-- CSV导入导出按钮 -->
      <div class="csv-management-section">
        <div class="csv-buttons">
          <button 
            class="export-csv-btn" 
            @click="exportChainStructure"
            :disabled="csvExportStatus === 'exporting' || canvasNodes.length === 0"
            title="将当前链结构导出为CSV文件"
          >
            {{ csvExportStatus === 'exporting' ? '导出中...' : '📄 导出CSV' }}
          </button>
          <button 
            class="import-csv-btn" 
            @click="importChainStructure"
            :disabled="csvImportStatus === 'importing'"
            title="从CSV文件导入链结构"
          >
            {{ csvImportStatus === 'importing' ? '导入中...' : '📂 导入CSV' }}
          </button>
        </div>
        <div v-if="lastCsvMessage" class="csv-result" :class="csvImportStatus === 'success' || csvExportStatus === 'success' ? 'success' : csvImportStatus === 'error' || csvExportStatus === 'error' ? 'error' : 'info'">
          <small>{{ lastCsvMessage }}</small>
        </div>
      </div>
    </aside>

    <!-- 弹出窗口 -->
    <div v-if="showModal" class="modal-overlay" @click="cancelAddNode">
      <div class="modal" @click.stop>
        <div class="modal-header">
          <h3>{{ editingNodeId !== null ? '编辑节点' : '新增节点' }}</h3>
          <button class="close-btn" @click="cancelAddNode">&times;</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>节点名称:</label>
            <input v-model="modalNodeName" placeholder="请输入节点名称" />
          </div>
          <div class="form-group">
            <label>后端数量:</label>
            <input type="number" min="1" max="8" v-model.number="modalNodeBackends" />
          </div>
          <div class="form-group">
            <label>节点层级:</label>
            <input type="number" min="1" max="10" v-model.number="modalNodeLevel" placeholder="1-10" />
          </div>
          <div class="form-group">
            <label>前端IP地址:</label>
            <input v-model="modalFrontendIp" placeholder="请输入前端IP地址" />
          </div>
          <div class="form-group">
            <label>后端IP地址:</label>
            <div v-for="(_, idx) in modalBackendIps" :key="idx" class="backend-ip-input">
              <label>后端 {{ idx + 1 }}:</label>
              <input v-model="modalBackendIps[idx]" :placeholder="'请输入后端' + (idx + 1) + 'IP地址'" />
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" @click="cancelAddNode">取消</button>
          <button class="btn-confirm" @click="confirmAddNode">{{ editingNodeId !== null ? '保存' : '确认' }}</button>
        </div>
      </div>
    </div>

    <!-- 攻击效果展示窗口 -->
    <div v-if="showAttackEffectWindow" class="attack-effect-overlay" @click="closeAttackEffectWindow">
      <div class="attack-effect-window" @click.stop>
        <div class="attack-effect-header">
          <h3>攻击效果展示</h3>
          <button class="close-btn" @click="closeAttackEffectWindow">&times;</button>
        </div>
        
        <div class="attack-effect-content">
          <!-- 左上：DNS请求速率曲线图 -->
          <div class="chart-panel">
            <div class="panel-header">
              <h4>受害者收到DNS请求速率</h4>
            </div>
            <div class="chart-container">
              <svg class="rate-chart" viewBox="0 0 400 200">
                <!-- 网格线 -->
                <defs>
                  <pattern id="grid" width="50" height="30" patternUnits="userSpaceOnUse">
                    <path d="M 50 0 L 0 0 0 30" fill="none" stroke="#e5e7eb" stroke-width="0.5"/>
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#grid)" />
                
                <!-- Y轴标签 -->
                <text x="10" y="20" class="axis-label">2500</text>
                <text x="10" y="50" class="axis-label">2000</text>
                <text x="10" y="80" class="axis-label">1500</text>
                <text x="10" y="110" class="axis-label">1000</text>
                <text x="10" y="140" class="axis-label">500</text>
                <text x="10" y="170" class="axis-label">0</text>
                
                <!-- X轴标签 -->
                <text x="50" y="185" class="axis-label">00:00</text>
                <text x="150" y="185" class="axis-label">00:20</text>
                <text x="250" y="185" class="axis-label">00:40</text>
                <text x="350" y="185" class="axis-label">01:00</text>
                
                <!-- 曲线路径 -->
                <path :d="getRateChartPath()" fill="none" stroke="#dc2626" stroke-width="2" />
                
                <!-- 数据点 -->
                <circle v-for="(point, index) in attackEffectData.dnsRequestRate.data" 
                        :key="index"
                        :cx="50 + (index * 300 / (attackEffectData.dnsRequestRate.data.length - 1))" 
                        :cy="170 - (point.rate / attackEffectData.dnsRequestRate.maxRate * 150)"
                        r="3" fill="#dc2626" />
              </svg>
            </div>
          </div>
          
          <!-- 右上：攻击效果统计信息 -->
          <div class="stats-panel">
            <div class="panel-header">
              <h4>攻击效果统计信息</h4>
            </div>
            <div class="stats-content">
              <div class="stat-line">受害者收到的DNS请求数: 3484</div>
              <div class="stat-line">攻击已持续：10.09秒</div>
              <div class="stat-line">平均QPS：14.1</div>
              <div class="stat-line">请求域名统计（前五）：</div>
              <div class="stat-line">AAAA - aaaa.victim.nsdocker.48232025.xyz.: 1321次</div>
              <div class="stat-line">AAAA - victim2.nsdocker.48232025.xyz.: 1136次</div>
              <div class="stat-line">AAAA - drsl172l20l3l21l.nsdocker.48232025.xyz.: 1092次</div>
              <div class="stat-line">AAAA - drsl172l20l3l8l.nsdocker.48232025.xyz.: 1018次</div>
              <div class="stat-line">A - a.attacktest00005.nsdocker.48232025.xyz.: 973次</div>
            </div>
          </div>
          
          <!-- 下方：SSH日志窗口 -->
          <div class="ssh-panel">
            <div class="panel-header">
              <h4>SSH实时日志</h4>
              <div class="ssh-controls">
                <div class="connection-status" :class="sshConnectionStatus">
                  <span class="status-indicator"></span>
                  <span class="status-text">
                    {{ sshConnectionStatus === 'connected' ? '已连接' : 
                       sshConnectionStatus === 'connecting' ? '连接中...' : 
                       sshConnectionStatus === 'error' ? '连接错误' : '未连接' }}
                  </span>
                </div>
                <button class="ssh-btn" @click="refreshSSHLogs" :disabled="sshConnectionStatus === 'connecting'">
                  {{ sshConnectionStatus === 'connected' ? '重连' : '连接' }}
                </button>
                <button class="ssh-btn" @click="clearSSHLogs">清空</button>
              </div>
            </div>
            <div class="ssh-content">
              <div class="ssh-logs" ref="sshLogsContainer">
                <div v-for="(log, index) in attackEffectData.sshLogs" 
                     :key="index" 
                     class="ssh-log-line"
                     :class="{ 'error': log.includes('错误'), 'warning': log.includes('警告'), 'success': log.includes('成功') }">
                  {{ log }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.td-layout { position: fixed; top: 0; right: 0; bottom: 0; left: 260px; display: flex; overflow-x: auto; }
.td-canvas { position: relative; background: #fafafa; border: 1px dashed #e5e7eb; border-radius: 8px; overflow: hidden; user-select: none; outline: none; margin: 8px; flex-shrink: 0; }
.lines { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
.empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #9ca3af; font-size: 14px; }

.node { position: absolute; background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; box-shadow: 0 1px 2px rgba(0,0,0,.03); user-select: none; z-index: 1; }
.header { min-height: 32px; padding: 4px 8px; border-bottom: 1px solid #f1f5f9; font-weight: 600; background: #f8fafc; cursor: move; border-top-left-radius: 8px; border-top-right-radius: 8px; }
.node-title { font-size: 14px; line-height: 1.2; }
.ip-info { font-size: 11px; color: #6b7280; font-weight: normal; margin-top: 2px; }
.backends { list-style: none; padding: 8px; margin: 0; display: grid; gap: 6px; }
.backends li { position: relative; display: flex; align-items: center; height: 26px; padding: 0 4px 0 8px; border: 1px dashed #e5e7eb; border-radius: 6px; }
.backend-content { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1; margin-right: 20px; }
.backend-label { font-size: 12px; line-height: 1.2; }
.backend-ip { font-size: 10px; color: #6b7280; margin-top: 1px; }
.port { width: 10px; height: 10px; border-radius: 9999px; background: #22c55e; border: 1px solid #16a34a; }
.port.front { position: absolute; top: 11px; }
.port.front-left { left: 8px; }
.port.back { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); width: 10px; height: 10px; }
.front-hit { position: absolute; left: 0; top: 0; width: 32px; height: 32px; }
.backs-hit { list-style: none; padding: 8px; margin: 0; }
.backs-hit li { height: 26px; }

.td-sidebar { width: 280px; flex-shrink: 0; border-left: 1px solid #e5e7eb; padding: 12px; overflow: auto; margin: 8px 8px 8px 0; }
.form { display: grid; gap: 8px; margin-bottom: 12px; }
.auto-arrange-btn { 
  background: #10b981; 
  color: #fff; 
  border: none; 
  padding: 8px 16px; 
  border-radius: 6px; 
  cursor: pointer; 
  font-weight: 500; 
  font-size: 14px;
  transition: all 0.2s ease;
}
.auto-arrange-btn:hover { 
  background: #059669; 
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(16, 185, 129, 0.3);
}
.inline { display: flex; align-items: center; gap: 8px; }
input { border: 1px solid #d1d5db; border-radius: 6px; padding: 6px 8px; }
.primary { background: #3b82f6; color: #fff; border: none; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
.palette { list-style: none; padding: 0; margin: 8px 0; display: grid; gap: 8px; }
.pal-node { border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px; display: flex; justify-content: space-between; align-items: flex-start; }
.node-info { display: flex; flex-direction: column; gap: 2px; cursor: pointer; flex: 1; }
.sub { color: #6b7280; font-size: 12px; }
.ip-preview { color: #6b7280; font-size: 11px; }
.node-actions { display: flex; gap: 4px; margin-left: 8px; }
.edit-btn, .delete-btn { 
  background: none; 
  border: none; 
  padding: 4px; 
  cursor: pointer; 
  border-radius: 4px; 
  font-size: 14px;
  transition: background-color 0.2s ease;
}
.edit-btn:hover { background: #f3f4f6; }
.delete-btn:hover { background: #fef2f2; }

/* 生成攻击链按钮样式 */
.attack-chain-section { margin-top: 16px; padding-top: 12px; border-top: 1px solid #e5e7eb; }
.generate-attack-chain-btn { 
  width: 100%; 
  background: #dc2626; 
  color: #fff; 
  border: none; 
  padding: 12px 16px; 
  border-radius: 8px; 
  cursor: pointer; 
  font-weight: 500; 
  font-size: 14px;
  transition: all 0.2s ease;
  box-shadow: 0 2px 4px rgba(220, 38, 38, 0.2);
}
.generate-attack-chain-btn:hover { 
  background: #b91c1c; 
  transform: translateY(-1px);
  box-shadow: 0 4px 8px rgba(220, 38, 38, 0.3);
}
.generate-attack-chain-btn:active { 
  transform: translateY(0);
  box-shadow: 0 2px 4px rgba(220, 38, 38, 0.2);
}
.test-connection-btn { 
  width: 100%; 
  background: #3b82f6; 
  color: #fff; 
  border: none; 
  padding: 8px 16px; 
  border-radius: 6px; 
  cursor: pointer; 
  font-weight: 500; 
  font-size: 14px;
  margin-top: 8px;
  transition: all 0.2s ease;
}
.test-connection-btn:hover { 
  background: #2563eb; 
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(59, 130, 246, 0.3);
}
.server-info { 
  margin-top: 8px; 
  text-align: center; 
  color: #6b7280; 
  font-size: 11px; 
  line-height: 1.3;
}

/* 状态管理按钮样式 */
.state-management-section { margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e7eb; }
.state-buttons { display: flex; gap: 6px; margin-bottom: 8px; }
.save-btn, .clear-btn { 
  flex: 1; 
  padding: 8px 12px; 
  border: none; 
  border-radius: 6px; 
  cursor: pointer; 
  font-size: 12px;
  font-weight: 500;
  transition: all 0.2s ease;
}
.save-btn { 
  background: #10b981; 
  color: #fff; 
}
.save-btn:hover { 
  background: #059669; 
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(16, 185, 129, 0.3);
}
.clear-btn { 
  background: #f59e0b; 
  color: #fff; 
}
.clear-btn:hover { 
  background: #d97706; 
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(245, 158, 11, 0.3);
}
.auto-save-info { 
  text-align: center; 
  color: #6b7280; 
  font-size: 10px; 
  line-height: 1.3;
}

/* 攻击目标样式 */
.attack-target { position: absolute; z-index: 4; display: flex; flex-direction: column; align-items: center; cursor: crosshair; }
.target-icon { filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2)); transition: transform 0.2s ease; }
.attack-target:hover .target-icon { transform: scale(1.1); }
.target-ip-input { 
  width: 80px; 
  margin-top: 4px; 
  padding: 2px 4px; 
  border: 1px solid #dc2626; 
  border-radius: 4px; 
  font-size: 10px; 
  text-align: center; 
  background: rgba(255, 255, 255, 0.9);
  color: #dc2626;
  font-weight: 600;
}
.target-ip-input:focus { 
  outline: none; 
  border-color: #991b1b; 
  background: #fff;
  box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.2);
}
.target-ip-input::placeholder { color: #fca5a5; }

/* 右下角拖拽手柄 */
.resize-handle { position: absolute; right: 0; bottom: 0; width: 16px; height: 16px; background: #3b82f6; border-radius: 2px; cursor: nwse-resize; z-index: 3; }
.resize-handle:hover { background: #2563eb; }
.resize-handle::after { content: ''; position: absolute; right: 2px; bottom: 2px; width: 0; height: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 4px solid #fff; }

/* 弹出窗口样式 */
.modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.modal { background: #fff; border-radius: 8px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); width: 90%; max-width: 520px; max-height: 90vh; overflow-y: auto; }
.modal-header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid #e5e7eb; }
.modal-header h3 { margin: 0; font-size: 18px; font-weight: 600; }
.close-btn { background: none; border: none; font-size: 24px; cursor: pointer; color: #6b7280; }
.close-btn:hover { color: #374151; }
.modal-body { padding: 20px; }
.form-group { margin-bottom: 16px; }
.form-group label { display: block; margin-bottom: 4px; font-weight: 500; color: #374151; }
.form-group input { width: 100%; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px; box-sizing: border-box; }
.form-group input:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1); }
.form-group input[readonly] { background-color: #f9fafb; color: #6b7280; }
.backend-ip-input { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.backend-ip-input label { margin-bottom: 0; min-width: 80px; flex-shrink: 0; }
.backend-ip-input input { flex: 1; padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 14px; box-sizing: border-box; }
.modal-footer { display: flex; justify-content: flex-end; gap: 8px; padding: 16px 20px; border-top: 1px solid #e5e7eb; }
.btn-cancel { padding: 8px 16px; border: 1px solid #d1d5db; background: #fff; color: #374151; border-radius: 6px; cursor: pointer; }
.btn-cancel:hover { background: #f9fafb; }
.btn-confirm { padding: 8px 16px; border: none; background: #3b82f6; color: #fff; border-radius: 6px; cursor: pointer; }
.btn-confirm:hover { background: #2563eb; }

/* 发送状态样式 */
.send-result {
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 4px;
  text-align: center;
  font-size: 11px;
}

.send-result.success {
  background: #d1fae5;
  color: #065f46;
  border: 1px solid #a7f3d0;
}

.send-result.error {
  background: #fee2e2;
  color: #991b1b;
  border: 1px solid #fca5a5;
}

.send-result.idle {
  background: #f3f4f6;
  color: #374151;
  border: 1px solid #d1d5db;
}

.generate-attack-chain-btn:disabled {
  background: #9ca3af;
  cursor: not-allowed;
  transform: none;
}

.generate-attack-chain-btn:disabled:hover {
  background: #9ca3af;
  transform: none;
  box-shadow: none;
}

.test-connection-btn:disabled {
  background: #9ca3af;
  cursor: not-allowed;
  transform: none;
}

.test-connection-btn:disabled:hover {
  background: #9ca3af;
  transform: none;
  box-shadow: none;
}

.start-attack-btn {
  width: 100%;
  background: #dc2626;
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 500;
  font-size: 14px;
  margin-top: 8px;
  transition: background-color 0.2s;
}

.start-attack-btn:hover {
  background: #b91c1c;
}

/* CSV管理按钮样式 */
.csv-management-section { 
  margin-top: 12px; 
  padding-top: 12px; 
  border-top: 1px solid #e5e7eb; 
}
.csv-buttons { 
  display: flex; 
  gap: 6px; 
  margin-bottom: 8px; 
}
.export-csv-btn, .import-csv-btn { 
  flex: 1; 
  padding: 8px 12px; 
  border: none; 
  border-radius: 6px; 
  cursor: pointer; 
  font-size: 12px;
  font-weight: 500;
  transition: all 0.2s ease;
}
.export-csv-btn { 
  background: #10b981; 
  color: white; 
}
.export-csv-btn:hover:not(:disabled) { 
  background: #059669; 
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(16, 185, 129, 0.3);
}
.import-csv-btn { 
  background: #3b82f6; 
  color: white; 
}
.import-csv-btn:hover:not(:disabled) { 
  background: #2563eb; 
  transform: translateY(-1px);
  box-shadow: 0 2px 4px rgba(59, 130, 246, 0.3);
}
.export-csv-btn:disabled, .import-csv-btn:disabled {
  background: #9ca3af;
  cursor: not-allowed;
  transform: none;
}
.export-csv-btn:disabled:hover, .import-csv-btn:disabled:hover {
  background: #9ca3af;
  transform: none;
  box-shadow: none;
}
.csv-result {
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 4px;
  text-align: center;
  font-size: 11px;
}
.csv-result.success {
  background: #d1fae5;
  color: #065f46;
  border: 1px solid #a7f3d0;
}
.csv-result.error {
  background: #fee2e2;
  color: #991b1b;
  border: 1px solid #fca5a5;
}
.csv-result.info {
  background: #dbeafe;
  color: #1e40af;
  border: 1px solid #93c5fd;
}

/* 攻击效果展示窗口样式 */
.attack-effect-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
}

.attack-effect-window {
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);
  width: 90%;
  max-width: 1200px;
  max-height: 90vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.attack-effect-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 24px;
  border-bottom: 1px solid #e5e7eb;
  background: #f8fafc;
}

.attack-effect-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #1f2937;
}

.attack-effect-content {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 360px 200px;
  gap: 16px;
  padding: 20px;
  flex: 1;
  overflow: hidden;
}

/* 图表面板 */
.chart-panel {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.panel-header {
  padding: 12px 16px;
  background: #f8fafc;
  border-bottom: 1px solid #e5e7eb;
}

.panel-header h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: #374151;
}

.chart-container {
  flex: 1;
  padding: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.rate-chart {
  width: 100%;
  height: 100%;
}

.axis-label {
  font-size: 10px;
  fill: #6b7280;
  font-family: monospace;
}

/* 统计面板 */
.stats-panel {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.stats-content {
  flex: 1;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stat-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.stat-label {
  font-size: 12px;
  color: #6b7280;
  font-weight: 500;
}

.stat-value {
  font-size: 16px;
  font-weight: 600;
  color: #1f2937;
  font-family: monospace;
}

.stat-value.success {
  color: #059669;
}

.stat-value.warning {
  color: #d97706;
}

.stat-line {
  font-size: 14px;
  color: #000000;
  margin-bottom: 8px;
  line-height: 1.5;
  word-break: break-all;
  font-family: 'Courier New', monospace;
  display: block;
  width: 100%;
}

/* SSH面板 */
.ssh-panel {
  grid-column: 1 / -1;
  background: #1f2937;
  border: 1px solid #374151;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.ssh-panel .panel-header {
  background: #374151;
  border-bottom: 1px solid #4b5563;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.ssh-panel .panel-header h4 {
  color: #f9fafb;
}

.ssh-controls {
  display: flex;
  gap: 8px;
  align-items: center;
}

.connection-status {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
}

.connection-status.connected {
  background: #10b981;
  color: #f9fafb;
}

.connection-status.connecting {
  background: #f59e0b;
  color: #f9fafb;
}

.connection-status.error {
  background: #ef4444;
  color: #f9fafb;
}

.connection-status.disconnected {
  background: #6b7280;
  color: #f9fafb;
}

.status-indicator {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  animation: pulse 2s infinite;
}

.connection-status.connected .status-indicator {
  animation: none;
}

.connection-status.connecting .status-indicator {
  animation: pulse 1s infinite;
}

.connection-status.error .status-indicator {
  animation: none;
}

.connection-status.disconnected .status-indicator {
  animation: none;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

.ssh-btn {
  padding: 4px 8px;
  background: #4b5563;
  color: #f9fafb;
  border: none;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.ssh-btn:hover:not(:disabled) {
  background: #6b7280;
}

.ssh-btn:disabled {
  background: #374151;
  color: #9ca3af;
  cursor: not-allowed;
}

.ssh-content {
  flex: 1;
  overflow: hidden;
}

.ssh-logs {
  height: 100%;
  overflow-y: auto;
  padding: 8px;
  font-family: 'Courier New', monospace;
  font-size: 11px;
  line-height: 1.4;
}

.ssh-log-line {
  color: #d1d5db;
  margin-bottom: 2px;
  word-wrap: break-word;
}

.ssh-log-line.success {
  color: #10b981;
}

.ssh-log-line.warning {
  color: #f59e0b;
}

.ssh-log-line.error {
  color: #ef4444;
}

/* 响应式设计 */
@media (max-width: 1024px) {
  .attack-effect-content {
    grid-template-columns: 1fr;
    grid-template-rows: 320px 200px 200px;
  }
  
  .ssh-panel {
    grid-column: 1;
  }
}

@media (max-width: 768px) {
  .attack-effect-window {
    width: 95%;
    max-height: 95vh;
  }
  
  .attack-effect-content {
    padding: 12px;
    gap: 12px;
  }
  
  .stats-content {
    gap: 6px;
  }
}
</style>


