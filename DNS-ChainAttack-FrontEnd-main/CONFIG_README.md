# DNS链式攻击前端 - 配置说明

## 配置文件

项目使用 `public/config.json` 文件来管理攻击链数据的目的端口和服务器配置。

### 配置文件结构

```json
{
  "attackChain": {
    "targetPort": 8080,           // 目标服务器端口
    "targetHost": "localhost",    // 目标服务器主机
    "protocol": "http",           // 协议 (http/https)
    "endpoints": {
      "sendAttackData": "/api/attack/chain",  // 发送攻击数据的API端点
      "getStatus": "/api/attack/status"       // 获取状态的API端点
    },
    "timeout": 5000,             // 请求超时时间(毫秒)
    "retryCount": 3              // 重试次数
  },
  "description": "DNS链式攻击前端配置文件",
  "version": "1.0.0"
}
```

### 如何修改配置

1. **修改端口**: 更改 `targetPort` 字段
2. **修改主机**: 更改 `targetHost` 字段  
3. **修改协议**: 更改 `protocol` 字段 (http/https)
4. **修改API端点**: 更改 `endpoints` 中的路径
5. **修改超时时间**: 更改 `timeout` 字段
6. **修改重试次数**: 更改 `retryCount` 字段

### 使用示例

#### 发送到不同端口
```json
{
  "attackChain": {
    "targetPort": 9000,
    "targetHost": "192.168.1.100",
    "protocol": "http",
    "endpoints": {
      "sendAttackData": "/api/attack/chain",
      "getStatus": "/api/attack/status"
    },
    "timeout": 10000,
    "retryCount": 5
  }
}
```

#### 使用HTTPS协议
```json
{
  "attackChain": {
    "targetPort": 443,
    "targetHost": "api.example.com",
    "protocol": "https",
    "endpoints": {
      "sendAttackData": "/v1/attack/chain",
      "getStatus": "/v1/attack/status"
    },
    "timeout": 15000,
    "retryCount": 3
  }
}
```

## 功能说明

### 1. 自动配置加载
- 应用启动时自动读取 `public/config.json` 文件
- 如果配置文件不存在或格式错误，将使用默认配置
- 配置加载状态会在界面上显示

### 2. 动态目标服务器显示
- 界面会显示当前配置的目标服务器地址
- 格式: `协议://主机:端口`
- 例如: `http://localhost:8080`

### 3. 智能发送功能
- 使用配置中的目标服务器发送攻击链数据
- 支持JSON格式的数据传输
- 包含重试机制和超时控制
- 发送状态实时显示

### 4. 连接测试功能
- 可以测试与目标服务器的连接
- 使用配置中的状态检查端点
- 显示详细的连接测试结果

## 开发说明

### 服务架构
- `configService.ts`: 配置读取和管理服务
- `attackDataService.ts`: 攻击数据发送服务
- `TopologyDesigner.vue`: 主组件，集成配置功能

### 数据格式
发送的攻击链数据格式：
```json
{
  "nodes": [
    {
      "id": 1,
      "name": "节点名称",
      "backends": 2,
      "frontendIp": "192.168.1.1",
      "backendIps": ["192.168.1.2", "192.168.1.3"],
      "level": 1
    }
  ],
  "connections": [
    {
      "from": {"nodeId": 1, "kind": "frontend"},
      "to": {"nodeId": 2, "kind": "backend", "backendIndex": 0}
    }
  ],
  "targetNode": {
    "ip": "10.0.0.1",
    "port": 80
  },
  "timestamp": "2024-01-01T00:00:00.000Z",
  "attackId": "attack_1704067200000_abc123"
}
```

## 测试

### 1. 配置文件测试
访问 `http://localhost:5173/test-config.html` 来测试配置文件是否能正确加载。

### 2. 连接测试
在拓扑设计器界面中点击"测试连接"按钮来测试与目标服务器的连接。

### 3. 数据发送测试
1. 在拓扑设计器中添加节点和连接
2. 设置攻击目标IP
3. 点击"发送攻击链数据"按钮
4. 查看发送状态和结果

## 故障排除

### 常见问题

1. **配置加载失败**
   - 检查 `public/config.json` 文件是否存在
   - 检查JSON格式是否正确
   - 查看浏览器控制台的错误信息

2. **连接测试失败**
   - 检查目标服务器是否运行
   - 检查端口是否正确
   - 检查防火墙设置
   - 检查网络连接

3. **数据发送失败**
   - 确认目标服务器API端点正确
   - 检查服务器是否支持POST请求
   - 查看网络请求的详细信息

### 调试信息
- 打开浏览器开发者工具查看控制台输出
- 网络面板可以查看HTTP请求的详细信息
- 应用会在控制台输出详细的日志信息
