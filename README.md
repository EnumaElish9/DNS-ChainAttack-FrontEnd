# DNS链式攻击前端系统

一个基于Vue 3 + TypeScript的可视化DNS链式攻击拓扑设计器，支持实时攻击效果监控和SSE数据推送。

## 📋 项目概述

本项目是一个用于网络安全研究和测试的DNS链式攻击前端系统，提供可视化的网络拓扑设计、攻击链部署和实时效果监控功能。系统采用前后端分离架构，支持多种实时数据通信方式。

## ✨ 主要功能

### 🎨 可视化拓扑设计
- **拖拽式节点设计**：支持拖拽创建和编辑网络节点
- **智能连线系统**：可视化连接节点，支持前端到后端、后端到目标的连接
- **自动编排功能**：按层级自动排列节点，提高设计效率
- **画布操作**：支持节点拖拽移动、画布尺寸调整

### 🔗 攻击链管理
- **CSV格式转换**：自动将拓扑结构转换为三列CSV攻击链格式
- **数据验证**：完整的IP地址格式和连接关系验证
- **批量部署**：一键部署攻击链到后端服务器
- **状态监控**：实时显示部署状态和结果

### �� 实时效果监控
- **SSE实时推送**：通过Server-Sent Events接收后端实时数据
- **SSH日志流**：实时显示攻击过程中的SSH日志
- **攻击统计**：DNS请求速率图表和攻击效果统计
- **备用轮询**：SSE连接失败时自动切换到轮询模式

### �� 数据持久化
- **自动保存**：状态自动保存到localStorage
- **CSV导入导出**：支持拓扑结构的导入导出
- **配置管理**：灵活的配置文件系统

## 🏗️ 技术架构

### 前端技术栈
- **Vue 3** - 渐进式JavaScript框架
- **TypeScript** - 类型安全的JavaScript超集
- **Vite** - 快速的前端构建工具
- **Composition API** - Vue 3的组合式API

### 后端技术栈
- **Python Flask** - 轻量级Web框架
- **Server-Sent Events (SSE)** - 实时数据推送
- **CORS支持** - 跨域资源共享

### 数据通信
- **HTTP API** - RESTful接口通信
- **SSE** - 单向实时数据推送
- **轮询备用** - 网络异常时的降级方案

## 🚀 快速开始

### 环境要求
- Node.js >= 16.0.0
- Python >= 3.8
- 现代浏览器（支持ES6+）

### 安装步骤

1. **克隆项目**
```bash
git clone <repository-url>
cd DNS-ChainAttack-FrontEnd-main
```

2. **安装前端依赖**
```bash
npm install
```

3. **安装后端依赖**
```bash
pip install -r requirements.txt
```

4. **配置服务器**
```bash
# 复制配置文件
cp public/config.example.json public/config.json

# 编辑配置文件，设置目标服务器地址
vim public/config.json
```

5. **启动服务**

**启动后端服务器（3620端口）：**
```bash
python receiver_server.py
```

**启动前端开发服务器（380端口）：**
```bash
npm run dev
```

6. **访问应用**
- 前端界面：http://localhost:380
- 后端API：http://localhost:3620
- 外部访问：http://202.117.43.253:30380

## �� 项目结构
DNS-ChainAttack-FrontEnd-main/
├── public/
│ ├── config.json # 配置文件
│ └── index.html
├── src/
│ ├── components/
│ │ └── TopologyDesigner.vue # 主组件
│ ├── services/
│ │ ├── configService.ts # 配置管理
│ │ ├── attackDataService.ts # 攻击数据服务
│ │ ├── csvService.ts # CSV处理
│ │ └── attackChainService.ts
│ ├── App.vue
│ └── main.ts
├── received_data/ # 后端数据存储
├── receiver_server.py # 后端服务器
├── requirements.txt
└── README.md

## ⚙️ 配置说明

### 前端配置 (public/config.json)
```json
{
  "attackChain": {
    "targetPort": 3620,
    "targetHost": "192.168.200.53",
    "protocol": "http",
    "endpoints": {
      "sendAttackData": "/api/attack/chain",
      "getStatus": "/api/attack/status",
      "startAttack": "/api/attack/start"
    },
    "timeout": 10000,
    "retryCount": 3
  },
  "sse": {
    "url": "http://192.168.200.53:3620/api/victim-logs",
    "reconnectDelay": 3000,
    "maxReconnectAttempts": 5
  }
}
```

### 后端配置
- **端口**：3620（攻击链数据接收）
- **SSE端点**：/api/victim-logs
- **数据存储**：received_data/ 目录

## 🔧 使用指南

### 1. 创建攻击拓扑

1. **添加节点**：点击"新增可用节点"按钮
2. **配置节点**：
   - 设置节点名称
   - 配置前端IP地址
   - 设置后端IP地址列表
   - 指定节点层级
3. **添加到画布**：点击节点列表中的节点添加到画布
4. **建立连接**：从后端端口拖拽到前端端口建立连接

### 2. 部署攻击链

1. **设置攻击目标**：在画布右下角输入目标IP
2. **验证拓扑**：确保所有节点都有正确的连接关系
3. **部署攻击链**：点击"部署攻击链"按钮
4. **监控状态**：查看部署状态和结果

### 3. 实时监控

1. **查看攻击效果**：点击攻击目标查看效果窗口
2. **SSH日志**：实时查看攻击过程中的日志
3. **统计信息**：查看DNS请求速率和攻击统计

## 📡 API接口

### 攻击链接口
- `POST /api/attack/chain` - 接收攻击链数据
- `POST /api/attack/start` - 开始攻击
- `GET /api/attack/status` - 获取攻击状态

### SSE接口
- `GET /api/victim-logs` - 实时日志流

### 健康检查
- `GET /health` - 服务器健康状态

## 🔄 数据格式

### 攻击链CSV格式
```csv
parent_drs_in_ip,parent_drs_backend_ip,child_drs_in_ips
172.20.3.21,172.20.4.164,"172.20.3.27,172.20.3.8"
172.20.3.21,172.20.4.211,"172.20.3.27,172.20.3.8"
```

### SSE数据格式
```json
{
  "timestamp": "2024-01-01T12:00:00.000Z",
  "message": "SSH日志: 攻击进行中...",
  "source": "ssh",
  "level": "info"
}
```

## 🛠️ 开发指南

### 前端开发
```bash
# 启动开发服务器
npm run dev

# 构建生产版本
npm run build

# 类型检查
npm run type-check
```

### 后端开发
```bash
# 启动开发服务器
python receiver_server.py

# 安装依赖
pip install -r requirements.txt
```

## �� 故障排除

### 常见问题

1. **CORS跨域问题**
   - 确保后端服务器启用了CORS
   - 检查Vite代理配置

2. **SSE连接失败**
   - 检查网络连接
   - 验证SSE端点地址
   - 查看浏览器控制台错误

3. **攻击链部署失败**
   - 验证节点配置
   - 检查IP地址格式
   - 确认后端服务器运行状态

### 调试信息
- 打开浏览器开发者工具查看控制台
- 检查网络面板的HTTP请求
- 查看后端服务器日志

## 📈 项目进展

### 已完成功能
- ✅ 可视化拓扑设计器
- ✅ 攻击链CSV格式转换
- ✅ 后端数据接收服务器
- ✅ SSE实时数据推送
- ✅ 配置文件管理
- ✅ 自动编排功能
- ✅ 数据持久化
- ✅ CSV导入导出

### 待开发功能
- �� 攻击效果图表优化
- 🔄 多用户协作支持
- 🔄 攻击模板管理
- 🔄 性能监控面板

## �� 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 打开 Pull Request

## �� 许可证

本项目仅用于网络安全研究和教育目的。请遵守相关法律法规，不得用于非法用途。

## �� 联系方式

- 项目维护者：[您的姓名]
- 邮箱：[您的邮箱]
- 项目地址：[项目仓库地址]

## 🙏 致谢

感谢所有为网络安全研究做出贡献的开发者和研究人员。

---

**⚠️ 免责声明：本项目仅用于网络安全研究和教育目的。使用者需要遵守当地法律法规，不得将本项目用于任何非法活动。项目维护者不承担任何法律责任。**
