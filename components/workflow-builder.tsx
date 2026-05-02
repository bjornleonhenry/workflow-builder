"use client"

import type React from "react"

import { useState, useCallback, useRef, useEffect } from "react"
import ReactFlow, {
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  addEdge,
  Panel,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type NodeTypes,
  type EdgeTypes,
  type Node,
  type OnNodesChange,
  type OnEdgesChange,
  type NodeChange,
  type EdgeChange,
  MarkerType,
  type NodeDragHandler,
} from "reactflow"
import "reactflow/dist/style.css"
import { toast } from "@/components/ui/use-toast"
import { Button } from "@/components/ui/button"
import { Save, Upload, Play, Undo, Redo } from "lucide-react"
import NodeLibrary from "./node-library"
import NodeConfigPanel from "./node-config-panel"
import CustomEdge from "./custom-edge"
import { InputNode } from "./nodes/input-node"
import { OutputNode } from "./nodes/output-node"
import { ProcessNode } from "./nodes/process-node"
import { ConditionalNode } from "./nodes/conditional-node"
import { CodeNode } from "./nodes/code-node"
import { 
  generateNodeId, 
  createNode, 
  validateConnection, 
  getEdgesConnectedToNode,
  resetNodeIdCounter,
  validateEdges,
  cleanInvalidEdges,
} from "@/lib/workflow-utils"
import type { WorkflowNode } from "@/lib/types"

const nodeTypes: NodeTypes = {
  input: InputNode,
  output: OutputNode,
  process: ProcessNode,
  conditional: ConditionalNode,
  code: CodeNode,
}

const edgeTypes: EdgeTypes = {
  custom: CustomEdge,
}

type HistoryState = {
  nodes: Node[]
  edges: Edge[]
}

type HistoryAction = {
  type: "ADD_NODE" | "REMOVE_NODE" | "ADD_EDGE" | "REMOVE_EDGE" | "MOVE_NODE" | "UPDATE_NODE_DATA"
  nodesBefore: Node[]
  edgesBefore: Edge[]
  nodesAfter: Node[]
  edgesAfter: Edge[]
}

const MAX_HISTORY_SIZE = 100

export default function WorkflowBuilder() {
  const reactFlowWrapper = useRef<HTMLDivElement>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [selectedNode, setSelectedNode] = useState<Node | null>(null)
  const [reactFlowInstance, setReactFlowInstance] = useState<any>(null)
  
  const historyRef = useRef<HistoryAction[]>([])
  const historyIndexRef = useRef<number>(-1)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  
  const isUndoRedoRef = useRef(false)
  const nodesBeforeDragRef = useRef<Node[]>([])
  const isDraggingRef = useRef(false)
  const edgesBeforeDragRef = useRef<Edge[]>([])

  const saveToHistory = useCallback((action: HistoryAction) => {
    if (isUndoRedoRef.current) return
    
    if (historyIndexRef.current < historyRef.current.length - 1) {
      historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1)
    }
    
    historyRef.current.push(action)
    
    if (historyRef.current.length > MAX_HISTORY_SIZE) {
      historyRef.current.shift()
    } else {
      historyIndexRef.current++
    }
    
    setCanUndo(true)
    setCanRedo(false)
  }, [])

  const updateHistoryButtons = useCallback(() => {
    setCanUndo(historyIndexRef.current >= 0)
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1)
  }, [])

  const undo = useCallback(() => {
    if (historyIndexRef.current < 0) return
    
    isUndoRedoRef.current = true
    const action = historyRef.current[historyIndexRef.current]
    
    setNodes(action.nodesBefore)
    setEdges(action.edgesBefore)
    
    historyIndexRef.current--
    updateHistoryButtons()
    
    setTimeout(() => {
      isUndoRedoRef.current = false
    }, 0)
    
    toast({
      title: "Undo",
      description: "Previous action has been undone",
    })
  }, [setNodes, setEdges, updateHistoryButtons])

  const redo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return
    
    isUndoRedoRef.current = true
    historyIndexRef.current++
    const action = historyRef.current[historyIndexRef.current]
    
    setNodes(action.nodesAfter)
    setEdges(action.edgesAfter)
    
    updateHistoryButtons()
    
    setTimeout(() => {
      isUndoRedoRef.current = false
    }, 0)
    
    toast({
      title: "Redo",
      description: "Action has been redone",
    })
  }, [setNodes, setEdges, updateHistoryButtons])

  const onConnect = useCallback(
    (params: Edge | Connection) => {
      if (!params.source || !params.target) return
      
      const validation = validateConnection(params.source, params.target, edges)
      
      if (!validation.valid) {
        toast({
          title: "Invalid connection",
          description: validation.message || "Cannot create this connection",
          variant: "destructive",
        })
        return
      }
      
      const newEdge = { 
        ...params, 
        type: "custom" as const,
        id: `edge-${Date.now()}`,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#6366f1',
        },
        style: {
          stroke: '#6366f1',
          strokeWidth: 2,
        },
        animated: true,
      }
      
      const edgesAfter = addEdge(newEdge, edges)
      
      saveToHistory({
        type: "ADD_EDGE",
        nodesBefore: [...nodes],
        edgesBefore: [...edges],
        nodesAfter: [...nodes],
        edgesAfter,
      })
      
      setEdges(edgesAfter)
    },
    [edges, nodes, saveToHistory, setEdges],
  )

  const handleNodeDragStart: NodeDragHandler = useCallback(
    (_event, _node, _nodes) => {
      if (!isDraggingRef.current && !isUndoRedoRef.current) {
        nodesBeforeDragRef.current = JSON.parse(JSON.stringify(nodes))
        edgesBeforeDragRef.current = JSON.parse(JSON.stringify(edges))
        isDraggingRef.current = true
      }
    },
    [nodes, edges]
  )

  const handleNodeDragStop: NodeDragHandler = useCallback(
    (_event, _node, _nodes) => {
      if (isDraggingRef.current && nodesBeforeDragRef.current.length > 0) {
        const nodesBefore = nodesBeforeDragRef.current
        const edgesBefore = edgesBeforeDragRef.current
        
        const nodesChanged = JSON.stringify(nodesBefore) !== JSON.stringify(_nodes)
        
        if (nodesChanged) {
          saveToHistory({
            type: "MOVE_NODE",
            nodesBefore: nodesBefore,
            edgesBefore: edgesBefore,
            nodesAfter: JSON.parse(JSON.stringify(_nodes)),
            edgesAfter: JSON.parse(JSON.stringify(edges)),
          })
        }
        
        isDraggingRef.current = false
        nodesBeforeDragRef.current = []
        edgesBeforeDragRef.current = []
      }
    },
    [edges, saveToHistory]
  )

  const handleNodesChange: OnNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const removeChanges = changes.filter(c => c.type === 'remove')
      
      if (removeChanges.length > 0) {
        const nodeIdsToRemove = removeChanges.map(c => c.id)
        const nodesToRemove = nodes.filter(n => nodeIdsToRemove.includes(n.id))
        
        if (nodesToRemove.length > 0) {
          const edgesToRemove: Edge[] = []
          nodeIdsToRemove.forEach((nodeId) => {
            const connectedEdges = getEdgesConnectedToNode(nodeId, edges)
            edgesToRemove.push(...connectedEdges)
          })
          
          const nodesAfter = nodes.filter(n => !nodeIdsToRemove.includes(n.id))
          const edgeIdsToRemove = edgesToRemove.map(e => e.id)
          const edgesAfter = edges.filter(e => !edgeIdsToRemove.includes(e.id))
          
          saveToHistory({
            type: "REMOVE_NODE",
            nodesBefore: [...nodes],
            edgesBefore: [...edges],
            nodesAfter,
            edgesAfter,
          })
          
          setNodes(nodesAfter)
          setEdges(edgesAfter)
          
          if (selectedNode && nodeIdsToRemove.includes(selectedNode.id)) {
            setSelectedNode(null)
          }
          
          return
        }
      }
      
      onNodesChange(changes)
    },
    [nodes, edges, selectedNode, onNodesChange, setNodes, setEdges, saveToHistory],
  )

  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const removeChanges = changes.filter(c => c.type === 'remove')
      
      if (removeChanges.length > 0) {
        const edgeIdsToRemove = removeChanges.map(c => c.id)
        const edgesBefore = [...edges]
        const edgesAfter = edges.filter(e => !edgeIdsToRemove.includes(e.id))
        
        if (edgesBefore.length !== edgesAfter.length) {
          saveToHistory({
            type: "REMOVE_EDGE",
            nodesBefore: [...nodes],
            edgesBefore,
            nodesAfter: [...nodes],
            edgesAfter,
          })
          
          setEdges(edgesAfter)
          return
        }
      }
      
      onEdgesChange(changes)
    },
    [edges, nodes, onEdgesChange, setEdges, saveToHistory],
  )

  const onDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
  }, [])

  const onDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault()

      const reactFlowBounds = reactFlowWrapper.current?.getBoundingClientRect()
      const type = event.dataTransfer.getData("application/reactflow")

      if (typeof type === "undefined" || !type) {
        return
      }

      if (reactFlowBounds && reactFlowInstance) {
        const position = reactFlowInstance.screenToFlowPosition({
          x: event.clientX - reactFlowBounds.left,
          y: event.clientY - reactFlowBounds.top,
        })

        const newNode = createNode({
          type,
          position,
          id: generateNodeId(type),
        })

        const nodesBefore = [...nodes]
        const nodesAfter = [...nodes, newNode]
        
        saveToHistory({
          type: "ADD_NODE",
          nodesBefore,
          edgesBefore: [...edges],
          nodesAfter,
          edgesAfter: [...edges],
        })
        
        setNodes(nodesAfter)
      }
    },
    [reactFlowInstance, nodes, edges, saveToHistory, setNodes],
  )

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedNode(node)
  }, [])

  const onPaneClick = useCallback(() => {
    setSelectedNode(null)
  }, [])

  const updateNodeData = useCallback(
    (nodeId: string, data: any) => {
      const nodesBefore = [...nodes]
      const nodesAfter = nodes.map((node) => {
        if (node.id === nodeId) {
          return {
            ...node,
            data: {
              ...node.data,
              ...data,
            },
          }
        }
        return node
      })
      
      const hasChanges = JSON.stringify(nodesBefore) !== JSON.stringify(nodesAfter)
      
      if (hasChanges) {
        saveToHistory({
          type: "UPDATE_NODE_DATA",
          nodesBefore,
          edgesBefore: [...edges],
          nodesAfter,
          edgesAfter: [...edges],
        })
        
        setNodes(nodesAfter)
        
        if (selectedNode && selectedNode.id === nodeId) {
          const updatedNode = nodesAfter.find(n => n.id === nodeId)
          if (updatedNode) {
            setSelectedNode(updatedNode)
          }
        }
      }
    },
    [nodes, edges, selectedNode, saveToHistory, setNodes],
  )

  const saveWorkflow = () => {
    if (nodes.length === 0) {
      toast({
        title: "Nothing to save",
        description: "Add some nodes to your workflow first",
        variant: "destructive",
      })
      return
    }

    const validation = validateEdges(edges, nodes)
    
    if (!validation.valid) {
      toast({
        title: "Cannot save invalid workflow",
        description: `Found ${validation.errors.length} error(s): ${validation.errors.slice(0, 2).join('; ')}${validation.errors.length > 2 ? '...' : ''}`,
        variant: "destructive",
      })
      return
    }

    const { edges: cleanedEdges, cleaned } = cleanInvalidEdges(edges, nodes)
    
    const workflow = {
      nodes,
      edges: cleanedEdges,
    }

    const workflowString = JSON.stringify(workflow)
    localStorage.setItem("workflow", workflowString)

    if (cleaned.length > 0) {
      setEdges(cleanedEdges)
      toast({
        title: "Workflow saved with cleanup",
        description: `${cleaned.length} invalid edge(s) were removed before saving: ${cleaned.slice(0, 3).join('; ')}${cleaned.length > 3 ? '...' : ''}`,
        variant: "destructive",
      })
    } else {
      toast({
        title: "Workflow saved",
        description: "Your workflow has been saved successfully",
      })
    }
  }

  const loadWorkflow = () => {
    const savedWorkflow = localStorage.getItem("workflow")

    if (!savedWorkflow) {
      toast({
        title: "No saved workflow",
        description: "There is no workflow saved in your browser",
        variant: "destructive",
      })
      return
    }

    try {
      const { nodes: savedNodes, edges: savedEdges } = JSON.parse(savedWorkflow)
      
      if (!Array.isArray(savedNodes)) {
        throw new Error("Invalid workflow format: nodes must be an array")
      }
      
      const validatedEdges = Array.isArray(savedEdges) ? savedEdges : []
      
      const { edges: cleanedEdges, cleaned } = cleanInvalidEdges(validatedEdges, savedNodes)
      
      resetNodeIdCounter(savedNodes)
      
      historyRef.current = []
      historyIndexRef.current = -1
      updateHistoryButtons()
      
      setNodes(savedNodes)
      setEdges(cleanedEdges)
      setSelectedNode(null)
      
      if (cleaned.length > 0) {
        toast({
          title: "Workflow loaded with warnings",
          description: `${cleaned.length} invalid edge(s) were removed: ${cleaned.slice(0, 3).join('; ')}${cleaned.length > 3 ? '...' : ''}`,
          variant: "destructive",
        })
      } else {
        toast({
          title: "Workflow loaded",
          description: "Your workflow has been loaded successfully",
        })
      }
    } catch (error) {
      toast({
        title: "Error loading workflow",
        description: error instanceof Error ? error.message : "There was an error loading your workflow",
        variant: "destructive",
      })
    }
  }

  const executeWorkflow = () => {
    if (nodes.length === 0) {
      toast({
        title: "Nothing to execute",
        description: "Add some nodes to your workflow first",
        variant: "destructive",
      })
      return
    }

    toast({
      title: "Executing workflow",
      description: "Your workflow is being executed (simulation only in this MVP)",
    })

    setTimeout(() => {
      toast({
        title: "Workflow executed",
        description: "Your workflow has been executed successfully",
      })
    }, 2000)
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        if (e.shiftKey) {
          if (canRedo) {
            e.preventDefault()
            redo()
          }
        } else {
          if (canUndo) {
            e.preventDefault()
            undo()
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [canUndo, canRedo, undo, redo])

  return (
    <div className="flex h-screen">
      <div className="w-64 border-r border-gray-200 p-4 bg-gray-50">
        <h2 className="text-lg font-semibold mb-4">Node Library</h2>
        <NodeLibrary />
      </div>

      <div className="flex-1 flex flex-col">
        <div className="flex-1" ref={reactFlowWrapper}>
          <ReactFlowProvider>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={handleNodesChange}
              onEdgesChange={handleEdgesChange}
              onConnect={onConnect}
              onInit={setReactFlowInstance}
              onDrop={onDrop}
              onDragOver={onDragOver}
              onNodeClick={onNodeClick}
              onPaneClick={onPaneClick}
              onNodeDragStart={handleNodeDragStart}
              onNodeDragStop={handleNodeDragStop}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              snapToGrid
              snapGrid={[15, 15]}
              defaultEdgeOptions={{ type: "custom" }}
            >
              <Background />
              <Controls />
              <MiniMap />
              <Panel position="top-right">
                <div className="flex gap-2">
                  <Button 
                    onClick={undo} 
                    size="sm" 
                    variant="outline" 
                    disabled={!canUndo}
                  >
                    <Undo className="h-4 w-4 mr-2" />
                    Undo
                  </Button>
                  <Button 
                    onClick={redo} 
                    size="sm" 
                    variant="outline" 
                    disabled={!canRedo}
                  >
                    <Redo className="h-4 w-4 mr-2" />
                    Redo
                  </Button>
                  <Button onClick={saveWorkflow} size="sm" variant="outline">
                    <Save className="h-4 w-4 mr-2" />
                    Save
                  </Button>
                  <Button onClick={loadWorkflow} size="sm" variant="outline">
                    <Upload className="h-4 w-4 mr-2" />
                    Load
                  </Button>
                  <Button onClick={executeWorkflow} size="sm" variant="default">
                    <Play className="h-4 w-4 mr-2" />
                    Execute
                  </Button>
                </div>
              </Panel>
            </ReactFlow>
          </ReactFlowProvider>
        </div>
      </div>

      {selectedNode && (
        <div className="w-80 border-l border-gray-200 p-4 bg-gray-50">
          <NodeConfigPanel
            node={selectedNode as WorkflowNode}
            updateNodeData={updateNodeData}
            onClose={() => setSelectedNode(null)}
          />
        </div>
      )}
    </div>
  )
}
