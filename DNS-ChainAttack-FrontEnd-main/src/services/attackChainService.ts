// 攻击链服务 - 处理新的三列CSV格式
export interface AttackChainRow {
  parent_drs_in_ip: string      // 前一层前端节点IP
  parent_drs_backend_ip: string // 前一层后端节点IP  
  child_drs_in_ips: string      // 后一层前端节点IPs (逗号分隔)
}

export interface AttackChainCsvData {
  rows: AttackChainRow[]
  timestamp: string
  attackId: string
}

class AttackChainService {
  /**
   * 将拓扑结构转换为三列CSV格式的攻击链数据
   * @param nodes 节点数组
   * @param connections 连接数组
   * @param attackTarget 攻击目标
   * @returns AttackChainCsvData
   */
  convertTopologyToAttackChain(
    nodes: Array<{
      id: number
      name: string
      backends: number
      frontendIp?: string
      backendIps?: string[]
      level?: number
    }>,
    connections: Array<{
      from: { nodeId: number | 'target'; kind: 'frontend' | 'backend' | 'target'; backendIndex?: number }
      to: { nodeId: number | 'target'; kind: 'frontend' | 'backend' | 'target'; backendIndex?: number }
    }>,
    attackTarget?: { ip: string; port: number }
  ): AttackChainCsvData {
    const attackRows: AttackChainRow[] = []
    
    // 按层级分组节点
    const nodesByLevel = new Map<number, typeof nodes>()
    nodes.forEach(node => {
      const level = node.level || 1
      if (!nodesByLevel.has(level)) {
        nodesByLevel.set(level, [])
      }
      nodesByLevel.get(level)!.push(node)
    })
    
    // 按层级排序
    const sortedLevels = Array.from(nodesByLevel.keys()).sort((a, b) => a - b)
    
    // 处理每一层到下一层的连接
    for (let i = 0; i < sortedLevels.length - 1; i++) {
      const currentLevel = sortedLevels[i]
      const nextLevel = sortedLevels[i + 1]
      
      const currentNodes = nodesByLevel.get(currentLevel) || []
      const nextNodes = nodesByLevel.get(nextLevel) || []
      
      // 为每个当前层节点的每个后端IP创建攻击链
      currentNodes.forEach(currentNode => {
        if (!currentNode.frontendIp || !currentNode.backendIps) return
        
        // 获取连接到下一层的所有前端IP
        const nextLevelFrontendIps = nextNodes
          .filter(nextNode => nextNode.frontendIp)
          .map(nextNode => nextNode.frontendIp!)
        
        if (nextLevelFrontendIps.length === 0) return
        
        const childIpsStr = nextLevelFrontendIps.join(',')
        
        // 为每个后端IP创建一行
        currentNode.backendIps.forEach(backendIp => {
          attackRows.push({
            parent_drs_in_ip: currentNode.frontendIp!,
            parent_drs_backend_ip: backendIp,
            child_drs_in_ips: childIpsStr
          })
        })
      })
    }
    
    // 处理最后一层到攻击目标的连接
    if (attackTarget && sortedLevels.length > 0) {
      const lastLevel = sortedLevels[sortedLevels.length - 1]
      const lastNodes = nodesByLevel.get(lastLevel) || []
      
      lastNodes.forEach(lastNode => {
        if (!lastNode.frontendIp || !lastNode.backendIps) return
        
        lastNode.backendIps.forEach(backendIp => {
          attackRows.push({
            parent_drs_in_ip: lastNode.frontendIp!,
            parent_drs_backend_ip: backendIp,
            child_drs_in_ips: attackTarget.ip
          })
        })
      })
    }
    
    return {
      rows: attackRows,
      timestamp: new Date().toISOString(),
      attackId: this.generateAttackId()
    }
  }

  /**
   * 生成三列CSV格式的字符串
   * @param attackData 攻击链数据
   * @returns CSV字符串
   */
  generateCsvString(attackData: AttackChainCsvData): string {
    const csvRows: string[] = []
    
    // CSV头部
    csvRows.push('parent_drs_in_ip,parent_drs_backend_ip,child_drs_in_ips')
    
    // 数据行
    attackData.rows.forEach(row => {
      csvRows.push(`${row.parent_drs_in_ip},${row.parent_drs_backend_ip},"${row.child_drs_in_ips}"`)
    })
    
    return csvRows.join('\n')
  }

  /**
   * 下载CSV文件
   * @param csvContent CSV内容
   * @param filename 文件名
   */
  downloadCsvFile(csvContent: string, filename?: string): void {
    try {
      const defaultFilename = `attack_chain_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.csv`
      const finalFilename = filename || defaultFilename
      
      // 创建Blob对象
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      
      // 创建下载链接
      const link = document.createElement('a')
      if (link.download !== undefined) {
        const url = URL.createObjectURL(blob)
        link.setAttribute('href', url)
        link.setAttribute('download', finalFilename)
        link.style.visibility = 'hidden'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
      }
      
      console.log('CSV文件已下载:', finalFilename)
    } catch (error) {
      console.error('下载CSV文件失败:', error)
      throw new Error(`下载失败: ${error instanceof Error ? error.message : '未知错误'}`)
    }
  }

  /**
   * 生成攻击ID
   * @returns string
   */
  private generateAttackId(): string {
    return `attack_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  /**
   * 验证攻击链数据
   * @param attackData 攻击链数据
   * @returns 验证结果
   */
  validateAttackData(attackData: AttackChainCsvData): { valid: boolean; errors: string[] } {
    const errors: string[] = []
    
    if (!attackData.rows || attackData.rows.length === 0) {
      errors.push('攻击链数据为空')
      return { valid: false, errors }
    }
    
    attackData.rows.forEach((row, index) => {
      if (!row.parent_drs_in_ip || !row.parent_drs_backend_ip || !row.child_drs_in_ips) {
        errors.push(`第${index + 1}行数据不完整`)
      }
      
      // 验证IP格式（简单验证）
      const ipRegex = /^(\d{1,3}\.){3}\d{1,3}$/
      if (!ipRegex.test(row.parent_drs_in_ip)) {
        errors.push(`第${index + 1}行父节点前端IP格式错误: ${row.parent_drs_in_ip}`)
      }
      if (!ipRegex.test(row.parent_drs_backend_ip)) {
        errors.push(`第${index + 1}行父节点后端IP格式错误: ${row.parent_drs_backend_ip}`)
      }
      
      // 验证子节点IPs
      const childIps = row.child_drs_in_ips.split(',')
      childIps.forEach(childIp => {
        const trimmedIp = childIp.trim()
        if (!ipRegex.test(trimmedIp)) {
          errors.push(`第${index + 1}行子节点IP格式错误: ${trimmedIp}`)
        }
      })
    })
    
    return {
      valid: errors.length === 0,
      errors
    }
  }
}

// 导出单例实例
export const attackChainService = new AttackChainService()






