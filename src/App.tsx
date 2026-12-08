import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  useReactFlow,
  useNodesState,
  type Node,
  type NodeChangeset,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { TextStyle } from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Underline from '@tiptap/extension-underline'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Cloud,
  Download,
  GitBranch,
  Italic,
  Moon,
  Plus,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Underline as UnderlineIcon,
} from 'lucide-react'
import {
  addChildTopic,
  autoArrangeTopics,
  createDefaultMindMap,
  DEFAULT_MAP_SETTINGS,
  documentToMarkdown,
  findDirectionalTopic,
  getTopicLevels,
  parseMindMap,
  plainTextFromContent,
  removeTopicAndDescendants,
  serializeJson,
  serializeSmm,
  STORAGE_KEY,
  type ConnectorStyle,
  type LayoutMode,
  type MapSettings,
  type MindMapDocument,
  type MindMapTopic,
  type NodeShape,
  type TopicDirection,
} from './lib/mindmap'
import { buildInteractiveHtml, buildMapSvg } from './lib/exporters'
import { importMindMapFile } from './lib/importers'
import { resolveCanvasKeyAction } from './lib/keyboard'
import { getThemePalette, themePalettes } from './lib/themes'
import './App.css'

type TopicNodeData = {
  parentId: string | null
  direction: -1 | 1
  content: MindMapTopic['content']
  nodeShape: NodeShape
  level: number
  isEditing: boolean
  onContentChange?: (id: string, content: MindMapTopic['content']) => void
  onEditorReady?: (id: string, editor: Editor | null) => void
}

type TopicFlowNode = Node<TopicNodeData, 'topic'>
type ExportFormat = 'svg' | 'png' | 'jpg' | 'pdf' | 'smm' | 'json' | 'md' | 'html'
type SidebarTab = 'outline' | 'styles'

const colorOptions = [
  { name: 'Ink', value: '#1f2937' },
  { name: 'Coral', value: '#dc5a49' },
  { name: 'Ocean', value: '#3178c6' },
  { name: 'Leaf', value: '#21845b' },
  { name: 'Gold', value: '#c0842d' },
  { name: 'Violet', value: '#805ad5' },
]

const layoutOptions: { value: LayoutMode; label: string }[] = [
  { value: 'both', label: 'Mind map · both sides' },
  { value: 'right', label: 'Mind map · right' },
  { value: 'left', label: 'Mind map · left' },
  { value: 'timeline', label: 'Timeline' },
  { value: 'hierarchical', label: 'Hierarchical' },
]

const connectorOptions: { value: ConnectorStyle; label: string }[] = [
  { value: 'curved', label: 'Curved' },
  { value: 'elbow', label: 'Elbow' },
  { value: 'straight', label: 'Straight' },
]

const shapeOptions: { value: NodeShape; label: string }[] = [
  { value: 'rounded', label: 'Rounded' },
  { value: 'soft', label: 'Soft square' },
  { value: 'pill', label: 'Pill' },
  { value: 'rectangle', label: 'Rectangle' },
]

const exportOptions: { value: ExportFormat; label: string; detail: string }[] = [
  { value: 'svg', label: 'SVG image', detail: 'Scalable vector' },
  { value: 'png', label: 'PNG image', detail: 'High-quality image' },
  { value: 'jpg', label: 'JPG image', detail: 'Compressed image' },
  { value: 'pdf', label: 'PDF document', detail: 'Ready to print' },
  { value: 'smm', label: 'SMM project', detail: 'Mindloom native file' },
  { value: 'json', label: 'JSON data', detail: 'Map structure and rich text' },
  { value: 'md', label: 'Markdown', detail: 'Readable outline' },
  { value: 'html', label: 'Interactive HTML', detail: 'Standalone, shareable map' },
]

function toFlowNode(topic: MindMapTopic): TopicFlowNode {
  return {
    id: topic.id,
    type: 'topic',
    position: topic.position,
    data: {
      parentId: topic.parentId,
      direction: topic.direction,
      content: topic.content,
      nodeShape: DEFAULT_MAP_SETTINGS.nodeShape,
      level: 1,
      isEditing: false,
    },
  }
}

function toMindMapTopic(node: TopicFlowNode): MindMapTopic {
  return {
    id: node.id,
    parentId: node.data.parentId,
    position: node.position,
    direction: node.data.direction,
    content: node.data.content,
  }
}

function loadSavedMap(): { document: MindMapDocument; error: string | null } {
  try {
    return {
      document: parseMindMap(window.localStorage.getItem(STORAGE_KEY)),
      error: null,
    }
  } catch {
    return {
      document: createDefaultMindMap(),
      error: 'Your saved map could not be opened. A fresh map is ready.',
    }
  }
}

function TopicNodeView({ id, data, selected }: NodeProps<TopicFlowNode>) {
  const onEditorReady = data.onEditorReady
  const editor = useEditor({
    extensions: [StarterKit, Underline, TextStyle, Color],
    content: data.content,
    editable: data.isEditing,
    onUpdate: ({ editor: currentEditor }) => {
      data.onContentChange?.(id, currentEditor.getJSON())
    },
    editorProps: {
      attributes: {
        'aria-label': 'Topic text',
        class: 'topic-richtext',
      },
    },
  })

  useEffect(() => {
    if (!editor) return
    onEditorReady?.(id, editor)
    return () => onEditorReady?.(id, null)
  }, [editor, id, onEditorReady])

  useEffect(() => {
    if (!editor) return
    editor.setEditable(data.isEditing)
    if (data.isEditing) editor.commands.focus('end')
    else editor.commands.blur()
  }, [data.isEditing, editor])

  return (
    <div className={`topic-node topic-node-level-${Math.min(data.level, 3)} topic-shape-${data.nodeShape}${data.parentId === null ? ' topic-node-root' : ''}${selected ? ' topic-node-selected' : ''}${data.isEditing ? ' topic-node-editing' : ''}`}>
      <Handle
        type="target"
        position={Position.Left}
        id="target-left"
        isConnectable={false}
        className="topic-handle"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="target-right"
        isConnectable={false}
        className="topic-handle"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="target-top"
        isConnectable={false}
        className="topic-handle"
      />
      <Handle
        type="target"
        position={Position.Bottom}
        id="target-bottom"
        isConnectable={false}
        className="topic-handle"
      />
      <div className="topic-editor nodrag">
        <EditorContent editor={editor} />
      </div>
      <Handle
        type="source"
        position={Position.Left}
        id="source-left"
        isConnectable={false}
        className="topic-handle"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="source-right"
        isConnectable={false}
        className="topic-handle"
      />
      <Handle
        type="source"
        position={Position.Top}
        id="source-top"
        isConnectable={false}
        className="topic-handle"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="source-bottom"
        isConnectable={false}
        className="topic-handle"
      />
    </div>
  )
}

const nodeTypes = { topic: TopicNodeView } satisfies NodeTypes

function CanvasKeyboardShortcuts({
  onAddTopic,
  onDeleteTopic,
  onNavigateSelection,
  presentationMode,
  editing,
  hasSelection,
  onPresentationStep,
  onStopPresentation,
  onStopEditing,
}: {
  onAddTopic: () => void
  onDeleteTopic: () => void
  onNavigateSelection: (direction: TopicDirection) => void
  presentationMode: boolean
  editing: boolean
  hasSelection: boolean
  onPresentationStep: (direction: -1 | 1) => void
  onStopPresentation: () => void
  onStopEditing: () => void
}) {
  useEffect(() => {
    const canvas = window.document.querySelector('.map-canvas')
    if (!canvas) return

    const handleKeyDown = (event: Event) => {
      const keyboardEvent = event as KeyboardEvent
      const target = keyboardEvent.target as HTMLElement | null
      if (keyboardEvent.key === 'Tab' && target?.closest('.react-flow__controls')) return
      const action = resolveCanvasKeyAction(keyboardEvent.key, {
        editable: Boolean(target?.closest('[contenteditable="true"], input, textarea, select, button')),
        editing,
        hasSelection,
        modified: keyboardEvent.altKey || keyboardEvent.ctrlKey || keyboardEvent.metaKey,
        presentationMode,
        shiftKey: keyboardEvent.shiftKey,
      })
      if (!action) return
      keyboardEvent.preventDefault()
      keyboardEvent.stopPropagation()
      if (action.type === 'add-child') {
        onAddTopic()
      } else if (action.type === 'delete-selected') {
        onDeleteTopic()
      } else if (action.type === 'navigate-selection') {
        onNavigateSelection(action.direction)
      } else if (action.type === 'exit-presentation') {
        onStopPresentation()
      } else if (action.type === 'stop-editing') {
        onStopEditing()
      } else if (action.type === 'presentation-step') {
        onPresentationStep(action.direction)
      }
    }

    canvas.addEventListener('keydown', handleKeyDown, true)
    return () => canvas.removeEventListener('keydown', handleKeyDown, true)
  }, [editing, hasSelection, onAddTopic, onDeleteTopic, onNavigateSelection, onPresentationStep, onStopEditing, onStopPresentation, presentationMode])

  return null
}

function PresentationFocus({ node }: { node: TopicFlowNode | null }) {
  const { setCenter } = useReactFlow()
  const id = node?.id
  const x = node?.position.x
  const y = node?.position.y

  useEffect(() => {
    if (x === undefined || y === undefined) return
    void setCenter(x + 120, y + 34, { zoom: 1.8, duration: 400 })
    window.document.querySelector<HTMLElement>('.map-canvas')?.focus({ preventScroll: true })
  }, [id, setCenter, x, y])

  return null
}

function FitMapView({
  layout,
  nodeCount,
  revision,
}: {
  layout: LayoutMode
  nodeCount: number
  revision: number
}) {
  const { fitView } = useReactFlow()

  useEffect(() => {
    void fitView({ duration: 320, padding: 0.24 })
  }, [fitView, layout, nodeCount, revision])

  return null
}

function createFreshMindMap() {
  const document = createDefaultMindMap()
  const idPrefix = crypto.randomUUID()
  return {
    ...document,
    nodes: document.nodes.map((topic) => ({
      ...topic,
      id: `${idPrefix}-${topic.id}`,
      parentId: topic.parentId ? `${idPrefix}-${topic.parentId}` : null,
    })),
  }
}

function downloadFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

async function rasterizeSvg(svg: string, format: 'png' | 'jpg' | 'pdf'): Promise<Blob> {
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not render the map image'))
      image.src = svgUrl
    })
    const scale = 2
    const canvas = window.document.createElement('canvas')
    canvas.width = image.naturalWidth * scale
    canvas.height = image.naturalHeight * scale
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas export is not supported in this browser')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)

    if (format === 'pdf') {
      const { jsPDF } = await import('jspdf')
      const orientation = canvas.width >= canvas.height ? 'landscape' : 'portrait'
      const pdf = new jsPDF({
        orientation,
        unit: 'px',
        format: [canvas.width, canvas.height],
      })
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, canvas.width, canvas.height)
      return pdf.output('blob')
    }

    const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png'
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error('Could not create the exported image')),
        mimeType,
        0.94,
      )
    })
    return blob
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

function getTopicDepth(node: TopicFlowNode, nodes: TopicFlowNode[]) {
  let depth = 0
  let parentId = node.data.parentId
  while (parentId) {
    depth += 1
    parentId = nodes.find((item) => item.id === parentId)?.data.parentId ?? null
  }
  return depth
}

function App() {
  const [loadResult] = useState(loadSavedMap)
  const [title, setTitle] = useState(loadResult.document.title)
  const [settings, setSettings] = useState<MapSettings>(
    loadResult.document.settings ?? { ...DEFAULT_MAP_SETTINGS },
  )
  const [nodes, setNodes, onNodesChange] = useNodesState<TopicFlowNode>(
    loadResult.document.nodes.map(toFlowNode),
  )
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null)
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const [editors, setEditors] = useState<Map<string, Editor>>(() => new Map())
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('outline')
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<{
    document: MindMapDocument
    filename: string
  } | null>(null)
  const [presentationNodeId, setPresentationNodeId] = useState<string | null>(null)
  const [layoutRevision, setLayoutRevision] = useState(0)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>(
    loadResult.error ? 'error' : 'saved',
  )
  const [saveError, setSaveError] = useState(loadResult.error)

  const registerEditor = useCallback((id: string, editor: Editor | null) => {
    setEditors((current) => {
      const next = new Map(current)
      if (editor) next.set(id, editor)
      else next.delete(id)
      return next
    })
  }, [])

  const updateContent = useCallback(
    (id: string, content: MindMapTopic['content']) => {
      setSaveState('saving')
      setNodes((current) =>
        current.map((node) =>
          node.id === id ? { ...node, data: { ...node.data, content } } : node,
        ),
      )
    },
    [setNodes],
  )

  const topicLevels = useMemo(
    () => getTopicLevels(nodes.map(toMindMapTopic)),
    [nodes],
  )

  const handleNodesChange = useCallback(
    (changes: NodeChangeset<TopicFlowNode>) => {
      onNodesChange(changes)
      if ([...changes].some((change) => change.type !== 'select')) {
        setSaveState('saving')
      }
    },
    [onNodesChange],
  )

  const flowNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          nodeShape: settings.nodeShape,
          level: topicLevels.get(node.id) ?? 1,
          isEditing: editingNodeId === node.id,
          onContentChange: updateContent,
          onEditorReady: registerEditor,
        },
        className: presentationNodeId
          ? node.id === presentationNodeId
            ? 'presentation-focus'
            : 'presentation-faded'
          : undefined,
      })),
    [editingNodeId, nodes, presentationNodeId, registerEditor, settings.nodeShape, topicLevels, updateContent],
  )

  const edges = useMemo(
    () =>
      nodes.flatMap((node) => {
        const parentId = node.data.parentId
        if (!parentId) return []
        const horizontal = settings.layout !== 'hierarchical'
        const towardRight = node.data.direction === 1
        return [
          {
            id: `edge-${parentId}-${node.id}`,
            source: parentId,
            target: node.id,
            sourceHandle: horizontal
              ? towardRight ? 'source-right' : 'source-left'
              : 'source-bottom',
            targetHandle: horizontal
              ? towardRight ? 'target-left' : 'target-right'
              : 'target-top',
            type: settings.connectorStyle === 'curved'
              ? 'default' as const
              : settings.connectorStyle === 'elbow'
                ? 'smoothstep' as const
                : 'straight' as const,
            className: 'mindmap-edge',
            markerEnd: settings.arrowheads
              ? { type: MarkerType.ArrowClosed, color: settings.connectorColor }
              : undefined,
            style: {
              stroke: settings.connectorColor,
              strokeWidth: settings.connectorWidth,
            },
          },
        ]
      }),
    [nodes, settings.arrowheads, settings.connectorColor, settings.connectorStyle, settings.connectorWidth, settings.layout],
  )

  const activeNode = nodes.find((node) => node.id === activeNodeId)
  const activeEditor = editingNodeId ? editors.get(editingNodeId) ?? null : null
  const presentationNode = nodes.find((node) => node.id === presentationNodeId) ?? null
  const presentationIndex = nodes.findIndex((node) => node.id === presentationNodeId)
  const palette = getThemePalette(settings.theme)
  const activeEditorState = useEditorState({
    editor: activeEditor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold') ?? false,
      italic: editor?.isActive('italic') ?? false,
      underline: editor?.isActive('underline') ?? false,
      textColor: editor?.getAttributes('textStyle').color ?? null,
    }),
  })
  const exportName =
    title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mind-map'
  const themeStyle = {
    '--app-bg': palette.colors.app,
    '--panel-bg': palette.colors.panel,
    '--canvas-bg': palette.colors.canvas,
    '--text': palette.colors.text,
    '--muted': palette.colors.muted,
    '--border': palette.colors.border,
    '--accent': palette.colors.accent,
    '--accent-soft': palette.colors.accentSoft,
    '--node-bg': palette.colors.node,
    '--node-text': palette.colors.nodeText,
    '--root-node-bg': palette.colors.rootNode,
    '--root-node-text': palette.colors.rootText,
    '--edge-color': settings.connectorColor,
  } as CSSProperties

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const document: MindMapDocument = {
          title,
          nodes: nodes.map(toMindMapTopic),
          settings,
        }
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(document))
        setSaveState('saved')
        setSaveError(null)
      } catch {
        setSaveState('error')
        setSaveError('Autosave is unavailable in this browser. Export your map to keep a copy.')
      }
    }, 350)

    return () => window.clearTimeout(timer)
  }, [nodes, settings, title])

  const handleAddTopic = useCallback(() => {
    const root = nodes.find((node) => node.data.parentId === null)
    const parentId = activeNodeId && nodes.some((node) => node.id === activeNodeId)
      ? activeNodeId
      : root?.id
    if (!parentId) return
    const id = crypto.randomUUID()
    const topics = addChildTopic(nodes.map(toMindMapTopic), parentId, id)
    const arranged = settings.autoArrange
      ? autoArrangeTopics(topics, settings.layout)
      : topics
    setNodes(arranged.map((topic) => ({
      ...toFlowNode(topic),
      selected: topic.id === id,
    })))
    setActiveNodeId(id)
    setEditingNodeId(id)
    setLayoutRevision((revision) => revision + 1)
    setSaveState('saving')
  }, [activeNodeId, nodes, setNodes, settings.autoArrange, settings.layout])

  const handleRemoveTopic = () => {
    if (!activeNode || activeNode.data.parentId === null) return
    const parentId = activeNode.data.parentId
    const topics = removeTopicAndDescendants(nodes.map(toMindMapTopic), activeNode.id)
    const arranged = settings.autoArrange
      ? autoArrangeTopics(topics, settings.layout)
      : topics
    setNodes(arranged.map((topic) => ({
      ...toFlowNode(topic),
      selected: topic.id === parentId,
    })))
    setActiveNodeId(parentId)
    setEditingNodeId(null)
    setPresentationNodeId(null)
    setLayoutRevision((revision) => revision + 1)
    setSaveState('saving')
  }

  const handleNodeClick = useCallback((nodeId: string) => {
    if (activeNodeId === nodeId) {
      setEditingNodeId(nodeId)
    } else {
      setActiveNodeId(nodeId)
      setEditingNodeId(null)
      window.document.querySelector<HTMLElement>('.map-canvas')?.focus()
    }
  }, [activeNodeId])

  const handleOutlineSelection = (nodeId: string) => {
    setActiveNodeId(nodeId)
    setEditingNodeId(null)
    setNodes((current) =>
      current.map((node) => ({ ...node, selected: node.id === nodeId })),
    )
  }

  const handleNavigateSelection = useCallback((direction: TopicDirection) => {
    if (nodes.length === 0) return
    const rootId = nodes.find((node) => node.data.parentId === null)?.id
    const currentId = activeNodeId ?? rootId
    if (!currentId) return
    const nextId = activeNodeId
      ? findDirectionalTopic(nodes.map(toMindMapTopic), currentId, direction)
      : currentId
    if (!nextId) return
    setNodes((current) =>
      current.map((node) => ({ ...node, selected: node.id === nextId })),
    )
    setActiveNodeId(nextId)
    setEditingNodeId(null)
  }, [activeNodeId, nodes, setNodes])

  const handleStopEditing = useCallback(() => setEditingNodeId(null), [])

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setImportError(null)
    try {
      const imported = await importMindMapFile(file)
      setPendingImport({ document: imported, filename: file.name })
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'The selected file could not be imported.')
    }
  }

  const handleConfirmImport = () => {
    if (!pendingImport) return
    setTitle(pendingImport.document.title)
    setSettings(pendingImport.document.settings)
    setNodes(pendingImport.document.nodes.map(toFlowNode))
    setActiveNodeId(null)
    setEditingNodeId(null)
    setPresentationNodeId(null)
    setPendingImport(null)
    setExportOpen(false)
    setLayoutRevision((revision) => revision + 1)
    setSaveState('saving')
  }

  const handleNewMap = () => {
    const freshMap = createFreshMindMap()
    setTitle('Untitled mind map')
    setSettings({ ...DEFAULT_MAP_SETTINGS })
    setNodes(freshMap.nodes.map(toFlowNode))
    setActiveNodeId(null)
    setEditingNodeId(null)
    setPresentationNodeId(null)
    setLayoutRevision((revision) => revision + 1)
    setSaveState('saving')
  }

  const handleSettingsChange = <K extends keyof MapSettings>(
    key: K,
    value: MapSettings[K],
  ) => {
    setSettings((current) => ({ ...current, [key]: value }))
    setSaveState('saving')
  }

  const handleLayoutChange = (layout: LayoutMode) => {
    handleSettingsChange('layout', layout)
    if (settings.autoArrange) {
      setNodes(autoArrangeTopics(nodes.map(toMindMapTopic), layout).map(toFlowNode))
      setLayoutRevision((revision) => revision + 1)
    }
  }

  const handleAutoArrangeChange = (autoArrange: boolean) => {
    handleSettingsChange('autoArrange', autoArrange)
    if (autoArrange) {
      setNodes(autoArrangeTopics(nodes.map(toMindMapTopic), settings.layout).map(toFlowNode))
      setLayoutRevision((revision) => revision + 1)
      setSaveState('saving')
    }
  }

  const handleStepPresentation = useCallback((step: -1 | 1) => {
    if (nodes.length === 0) return
    const nextIndex = (presentationIndex + step + nodes.length) % nodes.length
    const nextId = nodes[nextIndex].id
    setPresentationNodeId(nextId)
    setActiveNodeId(nextId)
    setEditingNodeId(null)
  }, [nodes, presentationIndex])

  const handleStartPresentation = () => {
    const firstId = activeNodeId ?? nodes.find((node) => node.data.parentId === null)?.id
    if (!firstId) return
    setPresentationNodeId(firstId)
    setActiveNodeId(firstId)
    setEditingNodeId(null)
  }

  const handleStopPresentation = () => setPresentationNodeId(null)

  const handleExport = async (format: ExportFormat) => {
    setExportError(null)
    const document: MindMapDocument = {
      title,
      nodes: nodes.map(toMindMapTopic),
      settings,
    }
    try {
      if (format === 'json') {
        downloadFile(`${exportName}.json`, serializeJson(document), 'application/json')
      } else if (format === 'smm') {
        downloadFile(`${exportName}.smm`, serializeSmm(document), 'application/vnd.mindloom.smm+json')
      } else if (format === 'md') {
        downloadFile(`${exportName}.md`, documentToMarkdown(document), 'text/markdown')
      } else if (format === 'html') {
        downloadFile(`${exportName}.html`, buildInteractiveHtml(document), 'text/html')
      } else {
        const svg = buildMapSvg(document)
        if (format === 'svg') {
          downloadFile(`${exportName}.svg`, svg, 'image/svg+xml')
        } else {
          const blob = await rasterizeSvg(svg, format)
          downloadBlob(`${exportName}.${format === 'jpg' ? 'jpg' : format}`, blob)
        }
      }
      setExportOpen(false)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Export failed. Try another format.')
    }
  }

  return (
    <main className="app-shell" data-theme={settings.theme} style={themeStyle}>
      <header className="topbar">
        <a className="brand" href="/" aria-label="Mindloom home">
          <span className="brand-mark"><GitBranch size={19} strokeWidth={2.2} /></span>
          <span>mindloom</span>
        </a>
        <div className="topbar-divider" />
        <div className="document-title">
          <span className="document-eyebrow">MY MAPS</span>
          <input
            aria-label="Map title"
            className="title-input"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value)
              setSaveState('saving')
            }}
            maxLength={80}
          />
        </div>
        <div className="topbar-spacer" />
        <div className={`save-indicator save-${saveState}`} role="status">
          {saveState === 'saved' ? <Check size={14} /> : <Cloud size={14} />}
          <span>{saveState === 'error' ? 'Not saved' : saveState === 'saving' ? 'Saving…' : 'Saved'}</span>
        </div>
        {presentationNodeId ? (
          <div className="presentation-controls" aria-label="Presentation controls">
            <button type="button" className="presentation-step" aria-label="Previous topic" onClick={() => handleStepPresentation(-1)}>
              <ChevronLeft size={16} />
            </button>
            <span className="presentation-count" aria-live="polite">
              {presentationIndex + 1} / {nodes.length}
            </span>
            <button type="button" className="presentation-step" aria-label="Next topic" onClick={() => handleStepPresentation(1)}>
              <ChevronRight size={16} />
            </button>
            <button type="button" className="button presentation-exit" onClick={handleStopPresentation}>Exit focus</button>
          </div>
        ) : (
          <button className="button button-present" onClick={handleStartPresentation} type="button" title="Focus topics one by one">
            <Play size={14} fill="currentColor" />
            <span>Present</span>
          </button>
        )}
        <button
          className="button button-import"
          type="button"
          aria-label="Import a mind map"
          title="Import a mind map"
          onClick={() => importInputRef.current?.click()}
        >
          <Upload size={15} />
          <span>Import</span>
        </button>
        <input
          ref={importInputRef}
          className="import-file-input"
          type="file"
          accept=".smm,.json,.md,.markdown,.mm,.opml,.xmind,application/json,text/markdown,application/xml,text/xml"
          aria-label="Choose a mind map to import"
          onChange={(event) => void handleImportFile(event)}
        />
        <button className="button button-new" onClick={handleNewMap} type="button">
          <Plus size={16} />
          <span>New map</span>
        </button>
        <div className="export-wrap">
          <button
            className="button button-primary"
            type="button"
            aria-expanded={exportOpen}
            onClick={() => setExportOpen((open) => !open)}
          >
            <Download size={15} />
            <span>Export</span>
            <ChevronDown size={14} />
          </button>
          {exportOpen && (
            <div className="export-menu">
              <div className="export-menu-heading">Export map</div>
              {exportOptions.map((option) => (
                <button key={option.value} type="button" onClick={() => void handleExport(option.value)}>
                  <span className="export-format-badge">{option.value === 'html' ? 'WEB' : option.value.toUpperCase()}</span>
                  <span><strong>{option.label}</strong><small>{option.detail}</small></span>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className="workspace">
        <aside className={`sidebar${mobilePanelOpen ? ' sidebar-mobile-open' : ''}`}>
          <div className="sidebar-tabs" role="tablist" aria-label="Map panels">
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === 'outline'}
              className={`sidebar-tab${sidebarTab === 'outline' ? ' sidebar-tab-active' : ''}`}
              onClick={() => setSidebarTab('outline')}
            >
              <GitBranch size={14} /> Outline
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sidebarTab === 'styles'}
              className={`sidebar-tab${sidebarTab === 'styles' ? ' sidebar-tab-active' : ''}`}
              onClick={() => setSidebarTab('styles')}
            >
              <Settings2 size={14} /> Styles
            </button>
          </div>
          {sidebarTab === 'outline' ? (
            <>
              <div className="sidebar-heading">
                <span>All topics</span>
                <span className="topic-count">{nodes.length}</span>
              </div>
              <div className="outline-list" role="tree" aria-label="Map outline">
                {nodes.map((node) => {
                  const depth = getTopicDepth(node, nodes)
                  const label = plainTextFromContent(node.data.content).trim() || 'Untitled topic'
                  return (
                    <button
                      type="button"
                      role="treeitem"
                      aria-level={depth + 1}
                      aria-current={activeNodeId === node.id ? 'true' : undefined}
                      key={node.id}
                      className={`outline-item${activeNodeId === node.id ? ' outline-item-active' : ''}${depth === 0 ? ' outline-item-root' : ''}`}
                      style={{ paddingLeft: `${14 + depth * 16}px` }}
                      onClick={() => handleOutlineSelection(node.id)}
                      title={label}
                    >
                      <span className="outline-dot" />
                      <span className="outline-label">{label}</span>
                    </button>
                  )
                })}
              </div>
            </>
          ) : (
            <div className="styles-panel">
              <section className="style-section">
                <div className="style-section-heading">
                  <span>Color palettes</span>
                  <span>{themePalettes.length} themes</span>
                </div>
                <div className="theme-grid">
                  {themePalettes.map((theme) => (
                    <button
                      type="button"
                      key={theme.id}
                      className={`theme-card${settings.theme === theme.id ? ' theme-card-active' : ''}`}
                      aria-pressed={settings.theme === theme.id}
                      onClick={() => handleSettingsChange('theme', theme.id)}
                    >
                      <span className="theme-swatches" aria-hidden="true">
                        {[theme.colors.canvas, theme.colors.accent, theme.colors.rootNode, theme.colors.node].map((color, index) => (
                          <span key={`${theme.id}-${index}`} style={{ backgroundColor: color }} />
                        ))}
                      </span>
                      <span className="theme-card-copy">
                        <strong>{theme.name}</strong>
                        <small>{theme.category} · {theme.description}</small>
                      </span>
                      {theme.category === 'Dark' ? <Moon size={13} /> : <Sun size={13} />}
                    </button>
                  ))}
                </div>
              </section>

              <section className="style-section">
                <div className="style-section-heading"><span>Structure</span></div>
                <label className="field-label" htmlFor="layout-mode">Map layout</label>
                <select
                  id="layout-mode"
                  className="style-select"
                  value={settings.layout}
                  onChange={(event) => handleLayoutChange(event.target.value as LayoutMode)}
                >
                  {layoutOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <label className="toggle-row">
                  <span><strong>Auto-arrange</strong><small>Reflow branches when topics change</small></span>
                  <input
                    type="checkbox"
                    checked={settings.autoArrange}
                    onChange={(event) => handleAutoArrangeChange(event.target.checked)}
                  />
                </label>
                <button
                  type="button"
                  className="style-action"
                  onClick={() => {
                    setNodes(autoArrangeTopics(nodes.map(toMindMapTopic), settings.layout).map(toFlowNode))
                    setLayoutRevision((revision) => revision + 1)
                    setSaveState('saving')
                  }}
                >
                  <RotateCcw size={14} /> Arrange map now
                </button>
              </section>

              <section className="style-section">
                <div className="style-section-heading"><span>Connectors</span></div>
                <label className="field-label" htmlFor="connector-style">Line shape</label>
                <select
                  id="connector-style"
                  className="style-select"
                  value={settings.connectorStyle}
                  onChange={(event) => handleSettingsChange('connectorStyle', event.target.value as ConnectorStyle)}
                >
                  {connectorOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <label className="toggle-row">
                  <span><strong>Arrowheads</strong><small>Show direction on branches</small></span>
                  <input
                    type="checkbox"
                    checked={settings.arrowheads}
                    onChange={(event) => handleSettingsChange('arrowheads', event.target.checked)}
                  />
                </label>
                <label className="style-control-row" htmlFor="connector-color">
                  <span>Line color</span>
                  <input
                    id="connector-color"
                    type="color"
                    className="color-input"
                    value={settings.connectorColor}
                    onChange={(event) => handleSettingsChange('connectorColor', event.target.value)}
                  />
                </label>
                <label className="range-label" htmlFor="connector-width">
                  <span>Line weight</span><strong>{settings.connectorWidth}px</strong>
                </label>
                <input
                  id="connector-width"
                  type="range"
                  min="1"
                  max="6"
                  step="1"
                  value={settings.connectorWidth}
                  onChange={(event) => handleSettingsChange('connectorWidth', Number(event.target.value))}
                />
              </section>

              <section className="style-section">
                <div className="style-section-heading"><span>Topics</span></div>
                <label className="field-label" htmlFor="node-shape">Node shape</label>
                <select
                  id="node-shape"
                  className="style-select"
                  value={settings.nodeShape}
                  onChange={(event) => handleSettingsChange('nodeShape', event.target.value as NodeShape)}
                >
                  {shapeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </section>
            </div>
          )}
          <div className="sidebar-bottom">
            <span className="local-badge"><Cloud size={14} /> Stored on this device</span>
            <span className="sidebar-note">Your ideas stay yours. No account needed.</span>
          </div>
        </aside>

        <section className="editor-area" aria-label="Mind map editor">
          <div className="editor-toolbar">
            <div className="toolbar-group">
              <button type="button" className="tool-button tool-add" title="Add a child topic" aria-label="Add child topic" onClick={handleAddTopic}>
                <Plus size={16} />
                <span>Add topic</span>
              </button>
              <button
                type="button"
                className="tool-button mobile-panel-toggle"
                aria-label="Open outline and styles"
                title="Open outline and styles"
                onClick={() => setMobilePanelOpen((open) => !open)}
              >
                <Settings2 size={15} />
              </button>
              <span className="toolbar-divider" />
              <button
                type="button"
                className="tool-button"
                title="Delete selected topic"
                aria-label="Delete selected topic"
                disabled={!activeNode || activeNode.data.parentId === null}
                onClick={handleRemoveTopic}
              >
                <Trash2 size={16} />
              </button>
            </div>

            {activeEditor && (
              <>
                <span className="toolbar-divider" />
                <div className="toolbar-group format-group" aria-label="Text formatting">
                  <span className="format-hint">Format selection</span>
                  <button
                    className={`tool-button format-button${activeEditorState?.bold ? ' format-active' : ''}`}
                    type="button"
                    title="Bold"
                    aria-label="Bold"
                    aria-pressed={activeEditorState?.bold ?? false}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => activeEditor.chain().focus().toggleBold().run()}
                  >
                    <Bold size={16} />
                  </button>
                  <button
                    className={`tool-button format-button${activeEditorState?.italic ? ' format-active' : ''}`}
                    type="button"
                    title="Italic"
                    aria-label="Italic"
                    aria-pressed={activeEditorState?.italic ?? false}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => activeEditor.chain().focus().toggleItalic().run()}
                  >
                    <Italic size={16} />
                  </button>
                  <button
                    className={`tool-button format-button${activeEditorState?.underline ? ' format-active' : ''}`}
                    type="button"
                    title="Underline"
                    aria-label="Underline"
                    aria-pressed={activeEditorState?.underline ?? false}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => activeEditor.chain().focus().toggleUnderline().run()}
                  >
                    <UnderlineIcon size={16} />
                  </button>
                  <span className="palette-divider" />
                  <div className="color-palette" role="group" aria-label="Text color">
                    {colorOptions.map((color) => (
                      <button
                        key={color.value}
                        type="button"
                        className={`color-swatch${activeEditorState?.textColor === color.value ? ' color-swatch-active' : ''}`}
                        style={{ '--swatch': color.value } as CSSProperties}
                        aria-label={`Text color ${color.name}`}
                        title={color.name}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => activeEditor.chain().focus().setColor(color.value).run()}
                      />
                    ))}
                    <button
                      type="button"
                      className="clear-color"
                      title="Remove text color"
                      aria-label="Remove text color"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => activeEditor.chain().focus().unsetColor().run()}
                    >
                      A
                    </button>
                  </div>
                </div>
              </>
            )}

            <div className="toolbar-spacer" />
            <div className="toolbar-tip"><Sparkles size={14} /><span>Click to select · click again to edit</span></div>
          </div>

          <div className={`map-canvas${presentationNodeId ? ' presentation-mode' : ''}`} tabIndex={0} aria-label="Mind map canvas">
            {saveError && <div className="save-warning"><CircleHelp size={15} />{saveError}</div>}
            {exportError && <div className="export-warning" role="alert">{exportError}</div>}
            {importError && <div className="export-warning" role="alert">{importError}</div>}
            <ReactFlow
              nodes={flowNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={handleNodesChange}
              onNodeClick={(_, node) => handleNodeClick(node.id)}
              onPaneClick={() => {
                setActiveNodeId(null)
                setEditingNodeId(null)
              }}
              onSelectionChange={({ nodes: selectedNodes }) => {
                if (selectedNodes.length > 0) setActiveNodeId(selectedNodes[0].id)
              }}
              fitView
              fitViewOptions={{ padding: 0.26, maxZoom: 1.15 }}
              minZoom={0.25}
              maxZoom={1.8}
              nodesConnectable={false}
              edgesFocusable={false}
              deleteKeyCode={null}
              className="flow-map"
            >
              <Background
                variant={BackgroundVariant.Dots}
                gap={20}
                size={1.4}
                color={palette.colors.border}
                bgColor={palette.colors.canvas}
              />
              <Controls showInteractive={false} position="bottom-left" />
              <CanvasKeyboardShortcuts
                onAddTopic={handleAddTopic}
                onDeleteTopic={handleRemoveTopic}
                onNavigateSelection={handleNavigateSelection}
                presentationMode={presentationNodeId !== null}
                editing={editingNodeId !== null}
                hasSelection={activeNodeId !== null}
                onPresentationStep={handleStepPresentation}
                onStopPresentation={handleStopPresentation}
                onStopEditing={handleStopEditing}
              />
              <PresentationFocus node={presentationNode} />
              <FitMapView layout={settings.layout} nodeCount={nodes.length} revision={layoutRevision} />
            </ReactFlow>
            <div className="canvas-help">Arrow keys to select · Tab to add a child · Delete to remove · click again to edit · Drag to rearrange</div>
          </div>
        </section>
      </div>
      {pendingImport && (
        <div className="import-dialog-backdrop">
          <section
            className="import-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-dialog-title"
          >
            <h2 id="import-dialog-title">Replace current map?</h2>
            <p>
              Import <strong>{pendingImport.filename}</strong> and replace the map currently open?
              Other formats may not retain their original styling or attachments.
            </p>
            <div className="import-dialog-actions">
              <button type="button" className="button" onClick={() => setPendingImport(null)}>Cancel</button>
              <button type="button" className="button button-primary" onClick={handleConfirmImport}>Import map</button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
