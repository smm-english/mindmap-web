import type { JSONContent } from '@tiptap/core'

export const STORAGE_KEY = 'mindloom-mindmap-v1'
export const EXPORT_FOOTER = 'IES San Miguel de Meruelo - English Department'

export type ThemeId =
  | 'classic'
  | 'paper'
  | 'midnight'
  | 'nord'
  | 'dracula'
  | 'catppuccin-mocha'
  | 'catppuccin-latte'
  | 'solarized-light'
  | 'solarized-dark'

export type LayoutMode = 'right' | 'left' | 'both' | 'timeline' | 'hierarchical'
export type ConnectorStyle = 'curved' | 'elbow' | 'straight'
export type NodeShape = 'rounded' | 'pill' | 'rectangle' | 'soft'

export type MapSettings = {
  theme: ThemeId
  layout: LayoutMode
  autoArrange: boolean
  connectorStyle: ConnectorStyle
  connectorColor: string
  connectorWidth: number
  arrowheads: boolean
  nodeShape: NodeShape
}

export const DEFAULT_MAP_SETTINGS: MapSettings = {
  theme: 'classic',
  layout: 'both',
  autoArrange: true,
  connectorStyle: 'curved',
  connectorColor: '#b7c5c6',
  connectorWidth: 2,
  arrowheads: false,
  nodeShape: 'rounded',
}

export type MindMapTopic = {
  id: string
  parentId: string | null
  position: { x: number; y: number }
  direction: -1 | 1
  content: JSONContent
}

export type MindMapDocument = {
  title: string
  nodes: MindMapTopic[]
  settings: MapSettings
}

export type TopicDirection = 'left' | 'right' | 'up' | 'down'

export function getTopicLevels(topics: MindMapTopic[]): Map<string, number> {
  const topicsById = new Map(topics.map((topic) => [topic.id, topic]))
  const levels = new Map<string, number>()

  for (const topic of topics) {
    let level = 1
    let parentId = topic.parentId
    const visited = new Set([topic.id])
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId)
      level += 1
      parentId = topicsById.get(parentId)?.parentId ?? null
    }
    levels.set(topic.id, level)
  }
  return levels
}

export function findDirectionalTopic(
  topics: MindMapTopic[],
  selectedId: string,
  direction: TopicDirection,
): string | null {
  const selected = topics.find((topic) => topic.id === selectedId)
  if (!selected) return null

  let closestId: string | null = null
  let closestScore = Number.POSITIVE_INFINITY
  for (const topic of topics) {
    if (topic.id === selectedId) continue
    const dx = topic.position.x - selected.position.x
    const dy = topic.position.y - selected.position.y
    const primary = direction === 'left' ? -dx
      : direction === 'right' ? dx
        : direction === 'up' ? -dy : dy
    if (primary <= 0) continue
    const cross = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx)
    const score = primary + cross * 1.5
    if (score < closestScore) {
      closestId = topic.id
      closestScore = score
    }
  }
  return closestId
}

function textContent(text: string): JSONContent {
  return {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  }
}

export function createDefaultMindMap(): MindMapDocument {
  const document: MindMapDocument = {
    title: 'Untitled mind map',
    settings: { ...DEFAULT_MAP_SETTINGS },
    nodes: [
      {
        id: 'topic-root',
        parentId: null,
        position: { x: 0, y: 0 },
        direction: 1,
        content: textContent('A better way to think'),
      },
      {
        id: 'topic-capture',
        parentId: 'topic-root',
        position: { x: 350, y: -82 },
        direction: 1,
        content: textContent('Capture every idea'),
      },
      {
        id: 'topic-connect',
        parentId: 'topic-root',
        position: { x: -350, y: 0 },
        direction: -1,
        content: textContent('Connect the dots'),
      },
      {
        id: 'topic-create',
        parentId: 'topic-root',
        position: { x: 350, y: 98 },
        direction: 1,
        content: textContent('Make a plan'),
      },
    ],
  }
  document.nodes = autoArrangeTopics(document.nodes, document.settings.layout)
  return document
}

function normalizeSettings(value: unknown): MapSettings {
  if (!value || typeof value !== 'object') return { ...DEFAULT_MAP_SETTINGS }
  const settings = value as Partial<MapSettings>
  const themes: ThemeId[] = [
    'classic',
    'paper',
    'midnight',
    'nord',
    'dracula',
    'catppuccin-mocha',
    'catppuccin-latte',
    'solarized-light',
    'solarized-dark',
  ]
  const layouts: LayoutMode[] = ['right', 'left', 'both', 'timeline', 'hierarchical']
  const connectorStyles: ConnectorStyle[] = ['curved', 'elbow', 'straight']
  const nodeShapes: NodeShape[] = ['rounded', 'pill', 'rectangle', 'soft']
  const isHexColor = (color: unknown): color is string =>
    typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)

  return {
    theme: themes.includes(settings.theme as ThemeId)
      ? settings.theme as ThemeId
      : DEFAULT_MAP_SETTINGS.theme,
    layout: layouts.includes(settings.layout as LayoutMode)
      ? settings.layout as LayoutMode
      : DEFAULT_MAP_SETTINGS.layout,
    autoArrange: typeof settings.autoArrange === 'boolean'
      ? settings.autoArrange
      : DEFAULT_MAP_SETTINGS.autoArrange,
    connectorStyle: connectorStyles.includes(settings.connectorStyle as ConnectorStyle)
      ? settings.connectorStyle as ConnectorStyle
      : DEFAULT_MAP_SETTINGS.connectorStyle,
    connectorColor: isHexColor(settings.connectorColor)
      ? settings.connectorColor
      : DEFAULT_MAP_SETTINGS.connectorColor,
    connectorWidth: typeof settings.connectorWidth === 'number' && Number.isFinite(settings.connectorWidth)
      ? Math.min(6, Math.max(1, settings.connectorWidth))
      : DEFAULT_MAP_SETTINGS.connectorWidth,
    arrowheads: typeof settings.arrowheads === 'boolean'
      ? settings.arrowheads
      : DEFAULT_MAP_SETTINGS.arrowheads,
    nodeShape: nodeShapes.includes(settings.nodeShape as NodeShape)
      ? settings.nodeShape as NodeShape
      : DEFAULT_MAP_SETTINGS.nodeShape,
  }
}

function isMindMapTopic(value: unknown): value is MindMapTopic {
  if (!value || typeof value !== 'object') return false
  const topic = value as Partial<MindMapTopic>
  return (
    typeof topic.id === 'string' &&
    (topic.parentId === null || typeof topic.parentId === 'string') &&
    typeof topic.position?.x === 'number' &&
    Number.isFinite(topic.position.x) &&
    typeof topic.position?.y === 'number' &&
    Number.isFinite(topic.position.y) &&
    (topic.direction === -1 || topic.direction === 1) &&
    !!topic.content &&
    typeof topic.content === 'object' &&
    topic.content.type === 'doc'
  )
}

export function parseMindMap(raw: string | null): MindMapDocument {
  if (!raw) return createDefaultMindMap()

  const parsed: unknown = JSON.parse(raw)
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof (parsed as Partial<MindMapDocument>).title !== 'string' ||
    !Array.isArray((parsed as Partial<MindMapDocument>).nodes) ||
    (parsed as Partial<MindMapDocument>).nodes?.length === 0 ||
    !(parsed as Partial<MindMapDocument>).nodes?.every(isMindMapTopic)
  ) {
    throw new Error('Saved mind map has an unsupported format')
  }
  const document = parsed as MindMapDocument
  const ids = new Set(document.nodes.map((node) => node.id))
  if (
    ids.size !== document.nodes.length ||
    document.nodes.filter((node) => node.parentId === null).length !== 1 ||
    document.nodes.some((node) => node.parentId !== null && !ids.has(node.parentId))
  ) {
    throw new Error('Saved mind map has invalid topic relationships')
  }
  const topicsById = new Map(document.nodes.map((node) => [node.id, node]))
  for (const topic of document.nodes) {
    const ancestors = new Set([topic.id])
    let parentId = topic.parentId
    while (parentId) {
      if (ancestors.has(parentId)) {
        throw new Error('Saved mind map contains a topic cycle')
      }
      ancestors.add(parentId)
      parentId = topicsById.get(parentId)?.parentId ?? null
    }
  }
  return { ...document, settings: normalizeSettings(document.settings) }
}

export function addChildTopic(
  topics: MindMapTopic[],
  parentId: string,
  id: string,
): MindMapTopic[] {
  const parent = topics.find((topic) => topic.id === parentId)
  if (!parent || topics.some((topic) => topic.id === id)) return topics

  const siblings = topics.filter((topic) => topic.parentId === parentId)
  const direction: -1 | 1 =
    parent.parentId === null
      ? siblings.length % 2 === 0
        ? 1
        : -1
      : parent.direction
  const position =
    parent.parentId === null
      ? { x: direction * 350, y: Math.floor(siblings.length / 2) * 150 }
      : {
          x: parent.position.x + direction * 280,
          y: parent.position.y + siblings.length * 116,
        }

  return [
    ...topics,
    {
      id,
      parentId,
      position,
      direction,
      content: textContent('New topic'),
    },
  ]
}

export function removeTopicAndDescendants(
  topics: MindMapTopic[],
  id: string,
): MindMapTopic[] {
  const selected = topics.find((topic) => topic.id === id)
  if (!selected || selected.parentId === null) return topics

  const removed = new Set<string>([id])
  let changed = true
  while (changed) {
    changed = false
    for (const topic of topics) {
      if (topic.parentId && removed.has(topic.parentId) && !removed.has(topic.id)) {
        removed.add(topic.id)
        changed = true
      }
    }
  }
  return topics.filter((topic) => !removed.has(topic.id))
}

export function autoArrangeTopics(
  topics: MindMapTopic[],
  layout: LayoutMode,
): MindMapTopic[] {
  const root = topics.find((topic) => topic.parentId === null)
  if (!root) return topics

  const childrenByParent = new Map<string, MindMapTopic[]>()
  for (const topic of topics) {
    if (!topic.parentId) continue
    const siblings = childrenByParent.get(topic.parentId) ?? []
    siblings.push(topic)
    childrenByParent.set(topic.parentId, siblings)
  }

  const leafCounts = new Map<string, number>()
  const countLeaves = (topic: MindMapTopic, path = new Set<string>()): number => {
    const children = childrenByParent.get(topic.id) ?? []
    if (path.has(topic.id) || children.length === 0) return 1
    const nextPath = new Set(path).add(topic.id)
    const count = children.reduce((total, child) => total + countLeaves(child, nextPath), 0)
    leafCounts.set(topic.id, count)
    return count
  }
  const leafCount = (topic: MindMapTopic) =>
    leafCounts.get(topic.id) ?? countLeaves(topic)
  const positions = new Map<string, MindMapTopic>()
  const horizontalSpacing = layout === 'timeline' ? 350 : 310
  const verticalSpacing = layout === 'timeline' ? 128 : 112

  if (layout === 'hierarchical') {
    const totalLeaves = countLeaves(root)
    const place = (topic: MindMapTopic, depth: number, start: number) => {
      const span = leafCount(topic)
      const x = (start + (span - 1) / 2 - (totalLeaves - 1) / 2) * 170
      positions.set(topic.id, {
        ...topic,
        direction: 1,
        position: { x, y: depth * 155 },
      })
      let cursor = start
      for (const child of childrenByParent.get(topic.id) ?? []) {
        place(child, depth + 1, cursor)
        cursor += leafCount(child)
      }
    }
    place(root, 0, 0)
  } else {
    positions.set(root.id, {
      ...root,
      direction: 1,
      position: { x: 0, y: 0 },
    })

    const rootChildren = childrenByParent.get(root.id) ?? []
    const groups =
      layout === 'both'
        ? [
            { direction: -1 as const, topics: rootChildren.filter((_, index) => index % 2 === 1) },
            { direction: 1 as const, topics: rootChildren.filter((_, index) => index % 2 === 0) },
          ]
        : [
            {
              direction: layout === 'left' ? (-1 as const) : (1 as const),
              topics: rootChildren,
            },
          ]

    for (const group of groups) {
      const totalLeaves = group.topics.reduce((total, topic) => total + leafCount(topic), 0)
      let cursor = -((totalLeaves - 1) * verticalSpacing) / 2
      const place = (topic: MindMapTopic, depth: number, start: number) => {
        const span = leafCount(topic)
        const y = start + ((span - 1) * verticalSpacing) / 2
        positions.set(topic.id, {
          ...topic,
          direction: group.direction,
          position: { x: group.direction * depth * horizontalSpacing, y },
        })
        let childCursor = start
        for (const child of childrenByParent.get(topic.id) ?? []) {
          place(child, depth + 1, childCursor)
          childCursor += leafCount(child) * verticalSpacing
        }
      }

      for (const child of group.topics) {
        place(child, 1, cursor)
        cursor += leafCount(child) * verticalSpacing
      }
    }
  }

  return topics.map((topic) => positions.get(topic.id) ?? topic)
}

export function serializeSmm(document: MindMapDocument): string {
  return JSON.stringify(
    {
      format: 'mindloom-smm',
      version: 1,
      ...document,
      footer: EXPORT_FOOTER,
    },
    null,
    2,
  )
}

export function serializeJson(document: MindMapDocument): string {
  return JSON.stringify({ ...document, footer: EXPORT_FOOTER }, null, 2)
}

export function plainTextFromContent(content: JSONContent): string {
  if (content.type === 'text') return content.text ?? ''
  if (content.type === 'hardBreak') return '\n'
  const parts = (content.content ?? []).map(plainTextFromContent)
  return content.type === 'paragraph' || content.type === 'heading'
    ? parts.join('') + '\n'
    : parts.join('')
}

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function inlineMarkdown(content: JSONContent): string {
  if (content.type === 'hardBreak') return '  \n'
  if (content.type !== 'text') return (content.content ?? []).map(inlineMarkdown).join('')

  let text = escapeHtml(content.text ?? '')
  for (const mark of content.marks ?? []) {
    if (mark.type === 'bold') text = `**${text}**`
    if (mark.type === 'italic') text = `*${text}*`
    if (mark.type === 'underline') text = `<u>${text}</u>`
    if (mark.type === 'strike') text = `~~${text}~~`
    if (mark.type === 'code') text = `\`${text}\``
    if (mark.type === 'textStyle' && typeof mark.attrs?.color === 'string') {
      const color = escapeHtml(mark.attrs.color)
      text = `<span style="color: ${color}">${text}</span>`
    }
  }
  return text
}

function markdownForTopic(topic: MindMapTopic): string {
  const content = topic.content.content ?? []
  return content
    .map((block) => {
      if (block.type === 'paragraph' || block.type === 'heading') {
        return (block.content ?? []).map(inlineMarkdown).join('')
      }
      return inlineMarkdown(block)
    })
    .join(' ')
    .trim() || 'Untitled topic'
}

export function documentToMarkdown(document: MindMapDocument): string {
  const topicsByParent = new Map<string | null, MindMapTopic[]>()
  for (const topic of document.nodes) {
    const siblings = topicsByParent.get(topic.parentId) ?? []
    siblings.push(topic)
    topicsByParent.set(topic.parentId, siblings)
  }

  const lines: string[] = [`# ${document.title}`, '']
  const appendTopic = (topic: MindMapTopic, depth: number) => {
    lines.push(`${'  '.repeat(depth)}- ${markdownForTopic(topic)}`)
    for (const child of topicsByParent.get(topic.id) ?? []) {
      appendTopic(child, depth + 1)
    }
  }

  for (const root of topicsByParent.get(null) ?? []) appendTopic(root, 0)
  return `${lines.join('\n')}\n\n<sub>${escapeHtml(EXPORT_FOOTER)}</sub>\n`
}
