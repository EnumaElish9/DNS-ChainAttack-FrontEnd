import { configService, type AttackChainConfig } from './configService'
import { attackChainService, type AttackChainCsvData } from './attackChainService'

// 攻击链数据类型定义
export interface AttackChainData {
  nodes: Array<{
    id: number
    name: string
    backends: number
    frontendIp?: string
    backendIps?: string[]
    level?: number
  }>
  connections: Array<{
    from: { nodeId: number | 'target'; kind: 'frontend' | 'backend' | 'target'; backendIndex?: number }
    to: { nodeId: number | 'target'; kind: 'frontend' | 'backend' | 'target'; backendIndex?: number }
  }>
  targetNode?: {
    ip: string
    port: number
  }
  timestamp: string
  attackId: string
}

export interface AttackResponse {
  success: boolean
  message: string
  attackId?: string
  data?: any
}

class AttackDataService {
  private config: AttackChainConfig | null = null

  /**
   * 初始化服务
   */
  async init() {
    this.config = await configService.getAttackChainConfig()
  }

  /**
   * 发送攻击链数据到目标端口
   * @param attackData 攻击链数据
   * @returns Promise<AttackResponse>
   */
  async sendAttackChainData(attackData: AttackChainData): Promise<AttackResponse> {
    if (!this.config) {
      await this.init()
    }

    // 转换为CSV格式
    const csvData = attackChainService.convertTopologyToAttackChain(
      attackData.nodes,
      attackData.connections,
      attackData.targetNode
    )

    // 验证数据
    const validation = attackChainService.validateAttackData(csvData)
    if (!validation.valid) {
      throw new Error(`数据验证失败: ${validation.errors.join(', ')}`)
    }

    const url = await configService.getSendAttackDataUrl()
    
    try {
      console.log('发送攻击链数据到:', url)
      console.log('攻击链CSV数据:', csvData)

      // 生成CSV字符串
      const csvString = attackChainService.generateCsvString(csvData)
      console.log('发送的CSV内容:', csvString)

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Accept': 'text/plain'
        },
        body: csvString,
        signal: this.createTimeoutSignal(this.config!.timeout)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      // 服务器返回的是文本响应
      const responseText = await response.text()
      console.log('攻击数据发送成功:', responseText)

      // 成功发送后下载CSV文件进行验证
      try {
        attackChainService.downloadCsvFile(csvString, `sent_attack_chain_${csvData.attackId}.csv`)
        console.log('验证CSV文件已下载')
      } catch (downloadError) {
        console.warn('下载验证CSV文件失败:', downloadError)
      }

      return {
        success: true,
        message: '攻击链数据发送成功，验证文件已下载',
        attackId: csvData.attackId,
        data: { 
          response: responseText,
          csvData: csvData,
          rowCount: csvData.rows.length
        }
      }
    } catch (error) {
      console.error('发送攻击链数据失败:', error)
      
      // 重试逻辑
      return await this.retrySendAttackData(attackData, 1)
    }
  }

  /**
   * 重试发送攻击数据
   * @param attackData 攻击链数据
   * @param attempt 当前尝试次数
   * @returns Promise<AttackResponse>
   */
  private async retrySendAttackData(attackData: AttackChainData, attempt: number): Promise<AttackResponse> {
    if (attempt > this.config!.retryCount) {
      return {
        success: false,
        message: `发送失败，已重试 ${this.config!.retryCount} 次`
      }
    }

    console.log(`重试发送攻击数据，第 ${attempt} 次尝试`)
    
    // 等待一段时间后重试
    await new Promise(resolve => setTimeout(resolve, 1000 * attempt))

    try {
      // 转换为CSV格式
      const csvData = attackChainService.convertTopologyToAttackChain(
        attackData.nodes,
        attackData.connections,
        attackData.targetNode
      )

      const url = await configService.getSendAttackDataUrl()
      const csvString = attackChainService.generateCsvString(csvData)
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Accept': 'text/plain'
        },
        body: csvString,
        signal: this.createTimeoutSignal(this.config!.timeout)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      // 服务器返回的是文本响应
      const responseText = await response.text()
      console.log('重试发送成功:', responseText)

      // 成功发送后下载CSV文件进行验证
      try {
        attackChainService.downloadCsvFile(csvString, `sent_attack_chain_retry_${attempt}_${csvData.attackId}.csv`)
        console.log(`重试第${attempt}次验证CSV文件已下载`)
      } catch (downloadError) {
        console.warn('下载验证CSV文件失败:', downloadError)
      }

      return {
        success: true,
        message: `攻击链数据发送成功（第 ${attempt} 次重试），验证文件已下载`,
        attackId: csvData.attackId,
        data: { 
          response: responseText,
          csvData: csvData,
          rowCount: csvData.rows.length
        }
      }
    } catch (error) {
      console.error(`第 ${attempt} 次重试失败:`, error)
      return await this.retrySendAttackData(attackData, attempt + 1)
    }
  }

  /**
   * 获取攻击状态
   * @param attackId 攻击ID
   * @returns Promise<any>
   */
  async getAttackStatus(attackId: string): Promise<any> {
    if (!this.config) {
      await this.init()
    }

    const baseUrl = await configService.getTargetUrl()
    const url = `${baseUrl}${this.config!.endpoints.getStatus}?attackId=${attackId}`

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        },
        signal: this.createTimeoutSignal(this.config!.timeout)
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      // 尝试解析JSON，如果失败则返回文本
      try {
        return await response.json()
      } catch (jsonError) {
        const textResponse = await response.text()
        return { response: textResponse }
      }
    } catch (error) {
      console.error('获取攻击状态失败:', error)
      throw error
    }
  }

  /**
   * 创建超时信号
   * @param timeout 超时时间(毫秒)
   * @returns AbortSignal
   */
  private createTimeoutSignal(timeout: number): AbortSignal {
    const controller = new AbortController()
    setTimeout(() => {
      controller.abort()
    }, timeout)
    return controller.signal
  }

  /**
   * 生成攻击ID
   * @returns string
   */
  generateAttackId(): string {
    return `attack_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }
}

// 导出单例实例
export const attackDataService = new AttackDataService()
