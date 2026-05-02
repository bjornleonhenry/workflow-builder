import type { Node, XYPosition, Edge } from "reactflow"
import type { NodeData } from "./types"

let nodeIdCounter = 0

export const generateNodeId = (type: string): string => {
  nodeIdCounter++
  return `${type}-${nodeIdCounter}`
}

export const resetNodeIdCounter = (savedNodes: Node<NodeData>[]): void => {
  let maxCounter = 0
  savedNodes.forEach((node) => {
    const match = node.id.match(/^[^-]+-(\d+)$/)
    if (match) {
      const counter = parseInt(match[1], 10)
      if (counter > maxCounter) {
        maxCounter = counter
      }
    }
  })
  nodeIdCounter = maxCounter
}

export const createNode = ({
  type,
  position,
  id,
}: {
  type: string
  position: XYPosition
  id: string
}): Node<NodeData> => {
  const baseNode = {
    id,
    type,
    position,
    data: {
      label: getDefaultLabel(type),
      description: getDefaultDescription(type),
    },
  }

  switch (type) {
    case "input":
      return {
        ...baseNode,
        data: {
          ...baseNode.data,
          dataSource: "manual",
          sampleData: '{"example": "data"}',
        },
      }
    case "output":
      return {
        ...baseNode,
        data: {
          ...baseNode.data,
          outputType: "console",
          outputFormat: "json",
        },
      }
    case "process":
      return {
        ...baseNode,
        data: {
          ...baseNode.data,
          processType: "transform",
          processConfig: '{"operation": "map"}',
        },
      }
    case "conditional":
      return {
        ...baseNode,
        data: {
          ...baseNode.data,
          condition: "data.value > 0",
          trueLabel: "Yes",
          falseLabel: "No",
        },
      }
    case "code":
      return {
        ...baseNode,
        data: {
          ...baseNode.data,
          codeLanguage: "javascript",
          code: "// Write your code here\nfunction process(data) {\n  // Transform data\n  return data;\n}",
        },
      }
    default:
      return baseNode
  }
}

const getDefaultLabel = (type: string): string => {
  switch (type) {
    case "input":
      return "Input"
    case "output":
      return "Output"
    case "process":
      return "Process"
    case "conditional":
      return "Conditional"
    case "code":
      return "Code"
    default:
      return "Node"
  }
}

const getDefaultDescription = (type: string): string => {
  switch (type) {
    case "input":
      return "Data input node"
    case "output":
      return "Data output node"
    case "process":
      return "Data processing node"
    case "conditional":
      return "Conditional branching"
    case "code":
      return "Custom code execution"
    default:
      return "Workflow node"
  }
}

export const isSelfLoop = (source: string, target: string): boolean => {
  return source === target
}

export const isDuplicateEdge = (
  source: string,
  target: string,
  existingEdges: Edge[]
): boolean => {
  return existingEdges.some(
    (edge) => edge.source === source && edge.target === target
  )
}

export const wouldCreateCycle = (
  source: string,
  target: string,
  existingEdges: Edge[]
): boolean => {
  const adjacencyList: Record<string, string[]> = {}
  
  existingEdges.forEach((edge) => {
    if (!adjacencyList[edge.source]) {
      adjacencyList[edge.source] = []
    }
    adjacencyList[edge.source].push(edge.target)
  })
  
  if (!adjacencyList[source]) {
    adjacencyList[source] = []
  }
  adjacencyList[source].push(target)
  
  const visited: Set<string> = new Set()
  const recursionStack: Set<string> = new Set()
  
  const hasCycleDFS = (node: string): boolean => {
    visited.add(node)
    recursionStack.add(node)
    
    const neighbors = adjacencyList[node] || []
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (hasCycleDFS(neighbor)) {
          return true
        }
      } else if (recursionStack.has(neighbor)) {
        return true
      }
    }
    
    recursionStack.delete(node)
    return false
  }
  
  const allNodes = new Set<string>()
  Object.keys(adjacencyList).forEach((key) => {
    allNodes.add(key)
    adjacencyList[key].forEach((n) => allNodes.add(n))
  })
  
  for (const node of allNodes) {
    if (!visited.has(node)) {
      if (hasCycleDFS(node)) {
        return true
      }
    }
  }
  
  return false
}

export const validateConnection = (
  source: string,
  target: string,
  existingEdges: Edge[]
): { valid: boolean; message?: string } => {
  if (isSelfLoop(source, target)) {
    return { valid: false, message: "Cannot connect a node to itself" }
  }
  
  if (isDuplicateEdge(source, target, existingEdges)) {
    return { valid: false, message: "This connection already exists" }
  }
  
  if (wouldCreateCycle(source, target, existingEdges)) {
    return { valid: false, message: "This connection would create a cycle" }
  }
  
  return { valid: true }
}

export const getEdgesConnectedToNode = (
  nodeId: string,
  edges: Edge[]
): Edge[] => {
  return edges.filter((edge) => edge.source === nodeId || edge.target === nodeId)
}

export const hasCycle = (edges: Edge[]): boolean => {
  if (edges.length === 0) return false
  
  const adjacencyList: Record<string, string[]> = {}
  
  edges.forEach((edge) => {
    if (!adjacencyList[edge.source]) {
      adjacencyList[edge.source] = []
    }
    adjacencyList[edge.source].push(edge.target)
  })
  
  const visited: Set<string> = new Set()
  const recursionStack: Set<string> = new Set()
  
  const hasCycleDFS = (node: string): boolean => {
    visited.add(node)
    recursionStack.add(node)
    
    const neighbors = adjacencyList[node] || []
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (hasCycleDFS(neighbor)) {
          return true
        }
      } else if (recursionStack.has(neighbor)) {
        return true
      }
    }
    
    recursionStack.delete(node)
    return false
  }
  
  const allNodes = new Set<string>()
  Object.keys(adjacencyList).forEach((key) => {
    allNodes.add(key)
    adjacencyList[key].forEach((n) => allNodes.add(n))
  })
  
  for (const node of allNodes) {
    if (!visited.has(node)) {
      if (hasCycleDFS(node)) {
        return true
      }
    }
  }
  
  return false
}

export const validateEdges = (
  edges: Edge[],
  nodes: Node[]
): { valid: boolean; errors: string[]; warnings: string[] } => {
  const errors: string[] = []
  const warnings: string[] = []
  const nodeIds = new Set(nodes.map(n => n.id))
  
  edges.forEach((edge, index) => {
    if (isSelfLoop(edge.source, edge.target)) {
      errors.push(`Edge[${index}] (${edge.id}): Self-loop detected - source equals target (${edge.source})`)
    }
    
    if (!nodeIds.has(edge.source)) {
      errors.push(`Edge[${index}] (${edge.id}): Orphan edge - source node '${edge.source}' does not exist`)
    }
    if (!nodeIds.has(edge.target)) {
      errors.push(`Edge[${index}] (${edge.id}): Orphan edge - target node '${edge.target}' does not exist`)
    }
  })
  
  const edgePairs = new Map<string, number[]>()
  edges.forEach((edge, index) => {
    const key = `${edge.source}->${edge.target}`
    if (!edgePairs.has(key)) {
      edgePairs.set(key, [])
    }
    edgePairs.get(key)!.push(index)
  })
  
  edgePairs.forEach((indices, key) => {
    if (indices.length > 1) {
      const edgeIds = indices.map(i => edges[i].id).join(', ')
      warnings.push(`Duplicate edges for ${key}: edges [${edgeIds}]`)
    }
  })
  
  if (hasCycle(edges)) {
    errors.push('Cycle detected in the workflow graph')
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings
  }
}

export const cleanInvalidEdges = (
  edges: Edge[],
  nodes: Node[]
): { edges: Edge[]; cleaned: string[] } => {
  const nodeIds = new Set(nodes.map(n => n.id))
  const cleaned: string[] = []
  const seenPairs = new Set<string>()
  
  const result = edges.filter((edge) => {
    if (isSelfLoop(edge.source, edge.target)) {
      cleaned.push(`Removed self-loop edge: ${edge.id} (${edge.source} -> ${edge.target})`)
      return false
    }
    
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      cleaned.push(`Removed orphan edge: ${edge.id} (source: ${edge.source}, target: ${edge.target})`)
      return false
    }
    
    const pairKey = `${edge.source}->${edge.target}`
    if (seenPairs.has(pairKey)) {
      cleaned.push(`Removed duplicate edge: ${edge.id} (${edge.source} -> ${edge.target})`)
      return false
    }
    seenPairs.add(pairKey)
    
    return true
  })
  
  if (hasCycle(result)) {
    const { edges: acyclicEdges, cyclesRemoved } = removeCycles(result)
    cleaned.push(...cyclesRemoved)
    return { edges: acyclicEdges, cleaned }
  }
  
  return { edges: result, cleaned }
}

const removeCycles = (
  edges: Edge[]
): { edges: Edge[]; cyclesRemoved: string[] } => {
  if (!hasCycle(edges)) {
    return { edges, cyclesRemoved: [] }
  }
  
  const cyclesRemoved: string[] = []
  let remainingEdges = [...edges]
  
  while (hasCycle(remainingEdges)) {
    const adjacencyList: Record<string, string[]> = {}
    const edgeMap = new Map<string, Edge>()
    
    remainingEdges.forEach((edge) => {
      if (!adjacencyList[edge.source]) {
        adjacencyList[edge.source] = []
      }
      adjacencyList[edge.source].push(edge.target)
      edgeMap.set(`${edge.source}->${edge.target}`, edge)
    })
    
    const findCycleEdge = (): string | null => {
      const visited: Set<string> = new Set()
      const recursionStack: Set<string> = new Set()
      const path: string[] = []
      
      const dfs = (node: string): string | null => {
        visited.add(node)
        recursionStack.add(node)
        path.push(node)
        
        const neighbors = adjacencyList[node] || []
        for (const neighbor of neighbors) {
          if (!visited.has(neighbor)) {
            const result = dfs(neighbor)
            if (result) return result
          } else if (recursionStack.has(neighbor)) {
            return `${node}->${neighbor}`
          }
        }
        
        path.pop()
        recursionStack.delete(node)
        return null
      }
      
      const allNodes = new Set<string>()
      Object.keys(adjacencyList).forEach((key) => {
        allNodes.add(key)
        adjacencyList[key].forEach((n) => allNodes.add(n))
      })
      
      for (const node of allNodes) {
        if (!visited.has(node)) {
          const result = dfs(node)
          if (result) return result
        }
      }
      
      return null
    }
    
    const cycleEdgeKey = findCycleEdge()
    if (cycleEdgeKey) {
      const edgeToRemove = edgeMap.get(cycleEdgeKey)
      if (edgeToRemove) {
        cyclesRemoved.push(`Removed edge causing cycle: ${edgeToRemove.id} (${cycleEdgeKey})`)
        remainingEdges = remainingEdges.filter(e => e.id !== edgeToRemove.id)
      }
    } else {
      break
    }
  }
  
  return { edges: remainingEdges, cyclesRemoved }
}
