# 攻击链数据接收服务器

## 概述

这个Python脚本用于接收Vue组件发送的攻击链数据，监听 `http://192.168.200.53:3620/api/attack/chain` 端点。

## 功能特性

- ✅ 接收Vue组件发送的CSV格式攻击链数据
- ✅ 自动解析和验证CSV数据
- ✅ 保存原始数据和解析后的JSON数据
- ✅ 支持CORS跨域请求
- ✅ 提供健康检查和状态查询接口
- ✅ 详细的日志输出

## 快速启动

### 方法1: 使用启动脚本（推荐）

```bash
cd /home/ryc/DNS/DNS-ChainAttack-FrontEnd-main
./start_receiver.sh
```

### 方法2: 手动启动

```bash
# 1. 安装依赖
pip3 install -r requirements.txt

# 2. 启动服务器
python3 receiver_server.py
```

## API接口

### 1. 接收攻击链数据
```
POST /api/attack/chain
Content-Type: text/plain

parent_drs_in_ip,parent_drs_backend_ip,child_drs_in_ips
192.168.1.1,192.168.1.2,"192.168.1.3"
```

**响应示例:**
```json
{
  "success": true,
  "message": "请求已接收，攻击链正在后台部署。请在服务器控制台查看详细日志。",
  "timestamp": "2025-01-22T12:00:00.000000",
  "data_type": "csv",
  "content_length": 150,
  "csv_analysis": {
    "valid": true,
    "row_count": 2,
    "columns": ["parent_drs_in_ip", "parent_drs_backend_ip", "child_drs_in_ips"],
    "attack_chains": [...]
  }
}
```

### 2. 获取服务器状态
```
GET /api/attack/status
```

**响应示例:**
```json
{
  "server_status": "running",
  "total_received": 5,
  "last_update": "2025-01-22T12:00:00.000000",
  "data_directory": "received_data"
}
```

### 3. 健康检查
```
GET /health
```

### 4. 服务信息
```
GET /
```

## 数据存储

接收到的数据会保存在 `received_data/` 目录下：

```
received_data/
├── csv_20250122_120000.txt          # 原始CSV数据
├── parsed_attack_chain_20250122_120000.json  # 解析后的JSON数据
└── ...
```

### 文件格式说明

**原始数据文件 (csv_*.txt):**
```
接收时间: 2025-01-22T12:00:00.000000
数据类型: csv
Content-Type: text/plain; charset=utf-8
--------------------------------------------------
parent_drs_in_ip,parent_drs_backend_ip,child_drs_in_ips
192.168.1.1,192.168.1.2,"192.168.1.3"
```

**解析数据文件 (parsed_*.json):**
```json
{
  "valid": true,
  "row_count": 2,
  "columns": ["parent_drs_in_ip", "parent_drs_backend_ip", "child_drs_in_ips"],
  "attack_chains": [
    {
      "chain_id": 1,
      "parent_frontend": "192.168.1.1",
      "parent_backend": "192.168.1.2",
      "child_frontend": ["192.168.1.3"]
    }
  ]
}
```

## 日志输出

服务器运行时会输出详细的日志信息：

```
============================================================
🔄 接收到新的攻击链数据
时间: 2025-01-22T12:00:00.000000
Content-Type: text/plain; charset=utf-8
Content-Length: 150
客户端IP: 192.168.200.100
============================================================
📄 接收到的数据内容:
parent_drs_in_ip,parent_drs_backend_ip,child_drs_in_ips
192.168.1.1,192.168.1.2,"192.168.1.3"

📊 数据长度: 150 字符

✅ 数据已保存到: received_data/csv_20250122_120000.txt

✅ CSV数据解析成功:
   - 行数: 2
   - 列数: 3
   - 攻击链数量: 1

✅ 解析数据已保存到: received_data/parsed_attack_chain_20250122_120000.json

🔗 攻击链详情:
   链 1: 192.168.1.1 -> 192.168.1.2 -> ['192.168.1.3']

✅ 响应发送成功
```

## 测试

### 使用curl测试

```bash
# 测试健康检查
curl http://192.168.200.53:3620/health

# 测试接收数据
curl -X POST http://192.168.200.53:3620/api/attack/chain \
  -H "Content-Type: text/plain" \
  -d 'parent_drs_in_ip,parent_drs_backend_ip,child_drs_in_ips
192.168.1.1,192.168.1.2,"192.168.1.3"'

# 测试状态查询
curl http://192.168.200.53:3620/api/attack/status
```

## 故障排除

### 1. 端口被占用
```bash
# 查看端口占用
lsof -i :3620

# 停止占用进程
pkill -f "python3.*receiver_server.py"
```

### 2. 权限问题
```bash
# 给启动脚本添加执行权限
chmod +x start_receiver.sh
```

### 3. Python依赖问题
```bash
# 重新安装依赖
pip3 install -r requirements.txt --force-reinstall
```

## 配置

服务器默认配置：
- **监听地址**: 0.0.0.0:3620
- **调试模式**: 开启
- **CORS**: 启用
- **数据目录**: received_data/

如需修改配置，请编辑 `receiver_server.py` 文件。

## 停止服务器

按 `Ctrl+C` 或发送SIGTERM信号：
```bash
pkill -f "python3.*receiver_server.py"
```





