import { strFromU8, unzipSync } from 'fflate'
import {
  autoArrangeTopics,
  DEFAULT_MAP_SETTINGS,
  parseMindMap,
  type MindMapDocument,
  type MindMapTopic,
} from './mindmap'

const MAX_FILE_SIZE = 25 * 1024 * 1024
const MAX_UNCOMPRESSED_SIZE = 100 * 1024 * 1024
const MAX_TOPICS = 10_000
const MAX_DEPTH = 100

type OutlineNode = {
  text: string
  children: OutlineNode[]
}

type XmlParserLike = {
  parseFromString(source: string, mimeType: string): Document
}

function documentFromOutline(title: string, roots: OutlineNode[]): MindMapDocument {
  if (roots.length === 0) throw new Error('The selected file contains no topics.')
  const root = roots.length === 1
    ? roots[0]
    : { text: title || 'Imported mind map', children: roots }
  const topics: MindMapTopic[] = []
  let nextId = 0

  const append = (
    outline: OutlineNode,
    parentId: string | null,
    direction: -1 | 1,
    depth: number,
  ) => {
    if (depth > MAX_DEPTH) throw new Error(`Mind maps can have at most ${MAX_DEPTH} levels.`)
    if (topics.length >= MAX_TOPICS) throw new Error(`Mind maps can have at most ${MAX_TOPICS} topics.`)
    const id = `imported-topic-${++nextId}`
    topics.push({
      id,
      parentId,
      position: { x: 0, y: 0 },
      direction,
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: outline.text || 'Untitled topic' }] }],
      },
    })
    outline.children.forEach((child, index) => {
      const childDirection = parentId === null
        ? index % 2 === 0 ? 1 : -1
        : direction
      append(child, id, childDirection, depth + 1)
    })
  }

  append(root, null, 1, 0)
  const settings = { ...DEFAULT_MAP_SETTINGS }
  return {
    title: title.trim() || root.text || 'Imported mind map',
    nodes: autoArrangeTopics(topics, settings.layout),
    settings,
  }
}

function decodeCommonEntities(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
}

function cleanMarkdownText(value: string): string {
  return decodeCommonEntities(value
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<span\b[^>]*>(.*?)<\/span>/gi, '$1')
    .replace(/<\/?u>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim())
}

export function parseMarkdownMindMap(markdown: string, fallbackTitle: string): MindMapDocument {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/)
  const hasListItems = lines.some((line) => /^\s*(?:[-*+]|\d+[.)])\s+/.test(line))
  const firstHeadingIndex = lines.findIndex((line) => /^#\s+/.test(line))
  const firstHeading = firstHeadingIndex >= 0
    ? lines[firstHeadingIndex].match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    : null
  const hasDocumentHeading = Boolean(firstHeading?.[1].length === 1 && hasListItems)
  const title = hasDocumentHeading
    ? cleanMarkdownText(firstHeading?.[2] ?? '')
    : fallbackTitle
  const entries: { depth: number; text: string }[] = []

  for (const [index, rawLine] of lines.entries()) {
    const line = rawLine.replace(/\t/g, '    ')
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (heading) {
      if (hasDocumentHeading && index === firstHeadingIndex) continue
      entries.push({
        depth: Math.max(0, heading[1].length - (hasDocumentHeading ? 2 : 1)),
        text: cleanMarkdownText(heading[2]),
      })
      continue
    }

    const listItem = line.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(?:\[(?: |x|X)\]\s*)?(.+?)\s*$/)
    if (!listItem) continue
    const indentation = listItem[1].replace(/\t/g, '    ').length
    entries.push({
      depth: Math.min(MAX_DEPTH, Math.floor(indentation / 2)),
      text: cleanMarkdownText(listItem[2]),
    })
  }

  if (entries.length === 0) {
    const fallback = hasDocumentHeading ? title : cleanMarkdownText(firstHeading?.[2] ?? fallbackTitle)
    entries.push({ depth: 0, text: fallback || 'Imported mind map' })
  }

  const roots: OutlineNode[] = []
  const stack: OutlineNode[] = []
  for (const entry of entries) {
    const node: OutlineNode = { text: entry.text, children: [] }
    const depth = Math.min(entry.depth, stack.length)
    if (depth === 0) roots.push(node)
    else stack[depth - 1].children.push(node)
    stack.length = depth
    stack.push(node)
  }
  return documentFromOutline(title || roots[0].text, roots)
}

function xmlChildren(element: Element, name: string): Element[] {
  return Array.from(element.childNodes).filter(
    (child): child is Element => child.nodeType === 1 &&
      (child as Element).localName.toLowerCase() === name.toLowerCase(),
  )
}

function xmlDescendants(element: Element, name: string): Element[] {
  const result: Element[] = []
  const visit = (parent: Element) => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType !== 1) continue
      const childElement = child as Element
      if (childElement.localName.toLowerCase() === name.toLowerCase()) result.push(childElement)
      visit(childElement)
    }
  }
  visit(element)
  return result
}

function xmlAttribute(element: Element, name: string): string | null {
  for (const attribute of Array.from(element.attributes)) {
    if (attribute.name.toLowerCase() === name.toLowerCase()) return attribute.value
  }
  return null
}

function parseXml(source: string, parser?: XmlParserLike): Document {
  const xml = (parser ?? new DOMParser()).parseFromString(source, 'application/xml')
  if (
    xml.documentElement.localName.toLowerCase() === 'parsererror' ||
    xml.getElementsByTagName('parsererror').length > 0
  ) {
    throw new Error('The selected XML mind map is malformed.')
  }
  return xml
}

function xmlTopic(element: Element, childNodes: (element: Element) => Element[], depth = 0): OutlineNode {
  if (depth > MAX_DEPTH) throw new Error(`Mind maps can have at most ${MAX_DEPTH} levels.`)
  const titleElement = xmlChildren(element, 'title')[0]
  const text = xmlAttribute(element, 'TEXT') ??
    xmlAttribute(element, 'text') ??
    titleElement?.textContent?.trim() ??
    element.textContent?.trim() ??
    'Untitled topic'
  return {
    text: text.trim() || 'Untitled topic',
    children: childNodes(element).map((child) => xmlTopic(child, childNodes, depth + 1)),
  }
}

export function parseFreeMindMindMap(
  source: string,
  fallbackTitle: string,
  parser?: XmlParserLike,
): MindMapDocument {
  const xml = parseXml(source, parser)
  const mapElement = xml.documentElement.localName.toLowerCase() === 'map'
    ? xml.documentElement
    : xmlDescendants(xml.documentElement, 'map')[0]
  if (!mapElement) throw new Error('The file is not a FreeMind map.')
  const title = xmlChildren(mapElement, 'title')[0]?.textContent?.trim() || fallbackTitle
  const roots = xmlChildren(mapElement, 'node').map((node) =>
    xmlTopic(node, (element) => xmlChildren(element, 'node')),
  )
  return documentFromOutline(title, roots)
}

export function parseOpmlMindMap(
  source: string,
  fallbackTitle: string,
  parser?: XmlParserLike,
): MindMapDocument {
  const xml = parseXml(source, parser)
  const title = xmlDescendants(xml.documentElement, 'head')
    .flatMap((head) => xmlChildren(head, 'title'))[0]?.textContent?.trim() || fallbackTitle
  const body = xmlDescendants(xml.documentElement, 'body')[0]
  if (!body) throw new Error('The file is not a valid OPML outline.')
  const roots = xmlChildren(body, 'outline').map((node) =>
    xmlTopic(node, (element) => xmlChildren(element, 'outline')),
  )
  return documentFromOutline(title, roots)
}

function xmindJsonTopic(value: unknown, depth = 0): OutlineNode {
  if (depth > MAX_DEPTH || !value || typeof value !== 'object') {
    throw new Error('The XMind file contains an unsupported topic structure.')
  }
  const topic = value as {
    title?: unknown
    children?: { attached?: unknown[]; detached?: unknown[] }
  }
  const title = typeof topic.title === 'string' ? topic.title.trim() : 'Untitled topic'
  const childTopics = [
    ...(Array.isArray(topic.children?.attached) ? topic.children.attached : []),
    ...(Array.isArray(topic.children?.detached) ? topic.children.detached : []),
  ]
  return {
    text: title || 'Untitled topic',
    children: childTopics.map((child) => xmindJsonTopic(child, depth + 1)),
  }
}

function parseXmindJson(source: string, fallbackTitle: string): MindMapDocument {
  const parsed: unknown = JSON.parse(source)
  const sheets = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { sheets?: unknown }).sheets)
      ? (parsed as { sheets: unknown[] }).sheets
      : [parsed]
  const roots: OutlineNode[] = []
  let title = fallbackTitle
  for (const item of sheets) {
    if (!item || typeof item !== 'object') continue
    const sheet = item as { title?: unknown; rootTopic?: unknown }
    if (typeof sheet.title === 'string' && title === fallbackTitle) title = sheet.title
    if (sheet.rootTopic) roots.push(xmindJsonTopic(sheet.rootTopic))
  }
  if (roots.length === 0) throw new Error('No XMind topics were found in this file.')
  return documentFromOutline(title, roots)
}

function parseXmindXml(source: string, fallbackTitle: string, parser?: XmlParserLike): MindMapDocument {
  const xml = parseXml(source, parser)
  const sheets = xmlDescendants(xml.documentElement, 'sheet')
  const roots: OutlineNode[] = []
  let title = fallbackTitle
  for (const sheet of sheets) {
    const sheetTitle = xmlChildren(sheet, 'title')[0]?.textContent?.trim()
    if (sheetTitle && title === fallbackTitle) title = sheetTitle
    const topic = xmlChildren(sheet, 'topic')[0]
    if (!topic) continue
    roots.push(xmlTopic(topic, (element) => {
      const containers = xmlChildren(element, 'children')
        .flatMap((childrenElement) => xmlChildren(childrenElement, 'topics'))
      const topicsContainers = containers.length > 0 ? containers : xmlChildren(element, 'topics')
      return topicsContainers.flatMap((container) => xmlChildren(container, 'topic'))
    }))
  }
  if (roots.length === 0) throw new Error('No XMind topics were found in this file.')
  return documentFromOutline(title, roots)
}

function fileTitle(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').trim() || 'Imported mind map'
}

export async function importMindMapFile(
  file: Pick<File, 'name' | 'size' | 'text' | 'arrayBuffer'>,
): Promise<MindMapDocument> {
  if (file.size > MAX_FILE_SIZE) throw new Error('Import files must be 25 MB or smaller.')
  const extension = file.name.split('.').pop()?.toLowerCase()
  const title = fileTitle(file.name)

  if (extension === 'xmind') {
    let archive: Record<string, Uint8Array>
    try {
      archive = unzipSync(new Uint8Array(await file.arrayBuffer()))
    } catch {
      throw new Error('This XMind archive could not be opened. It may be encrypted or damaged.')
    }
    const uncompressedSize = Object.values(archive).reduce(
      (total, entry) => total + entry.byteLength,
      0,
    )
    if (uncompressedSize > MAX_UNCOMPRESSED_SIZE) {
      throw new Error('The uncompressed XMind file is too large to import safely.')
    }
    const jsonFile = Object.keys(archive).find((path) => /(^|\/)content\.json$/i.test(path))
    if (jsonFile) return parseXmindJson(strFromU8(archive[jsonFile]), title)
    const xmlFile = Object.keys(archive).find((path) => /(^|\/)content\.xml$/i.test(path))
    if (xmlFile) return parseXmindXml(strFromU8(archive[xmlFile]), title)
    throw new Error('No content.json or content.xml was found in the XMind archive.')
  }

  const source = await file.text()
  if (extension === 'smm' || extension === 'json') {
    let parsed: unknown
    try {
      parsed = JSON.parse(source)
    } catch {
      throw new Error('This file is not valid JSON.')
    }
    if (extension === 'smm' && (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed as { format?: unknown }).format !== 'mindloom-smm' ||
      (parsed as { version?: unknown }).version !== 1
    )) {
      throw new Error('This .smm file is not a supported Mindloom project.')
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('This file does not contain a Mindloom mind map.')
    }
    const map = parsed as Partial<MindMapDocument>
    return parseMindMap(JSON.stringify({
      title: map.title,
      nodes: map.nodes,
      settings: map.settings,
    }))
  }
  if (extension === 'md' || extension === 'markdown') {
    return parseMarkdownMindMap(source, title)
  }
  if (extension === 'mm') return parseFreeMindMindMap(source, title)
  if (extension === 'opml') return parseOpmlMindMap(source, title)
  throw new Error('Supported imports: SMM, JSON, Markdown, FreeMind (.mm), OPML, and XMind.')
}
