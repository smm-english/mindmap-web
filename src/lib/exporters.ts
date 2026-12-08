import type { JSONContent } from '@tiptap/core'
import { EXPORT_FOOTER, getTopicLevels, type MindMapDocument, type MindMapTopic } from './mindmap'
import { getThemePalette } from './themes'

type TextRun = {
  text: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  color?: string
}

type ExportNode = {
  topic: MindMapTopic
  width: number
  height: number
  lines: TextRun[][]
  level: number
}

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function colorFromMarks(marks: JSONContent['marks']): string | undefined {
  const color = marks?.find((mark) => mark.type === 'textStyle')?.attrs?.color
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined
}

function inlineRuns(node: JSONContent): TextRun[] {
  if (node.type === 'text') {
    const marks = node.marks ?? []
    return [{
      text: node.text ?? '',
      bold: marks.some((mark) => mark.type === 'bold'),
      italic: marks.some((mark) => mark.type === 'italic'),
      underline: marks.some((mark) => mark.type === 'underline'),
      color: colorFromMarks(marks),
    }]
  }
  if (node.type === 'hardBreak') return [{ text: '\n' }]
  return (node.content ?? []).flatMap(inlineRuns)
}

function wrapText(content: JSONContent, maxCharacters: number): TextRun[][] {
  const lines: TextRun[][] = [[]]
  let lineLength = 0
  const blocks = content.content ?? []
  for (const [blockIndex, block] of blocks.entries()) {
    for (const run of inlineRuns(block)) {
      const parts = run.text.match(/\n|\s+|[^\s]+/g) ?? []
      for (const part of parts) {
        if (part === '\n') {
          lines.push([])
          lineLength = 0
          continue
        }
        if (/^\s+$/.test(part) && lineLength === 0) continue
        if (!/^\s+$/.test(part) && lineLength > 0 && lineLength + part.length > maxCharacters) {
          lines.push([])
          lineLength = 0
        }
        lines[lines.length - 1].push({ ...run, text: part })
        lineLength += part.length
      }
    }
    if (blockIndex < blocks.length - 1) {
      lines.push([])
      lineLength = 0
    }
  }
  return lines.map((line) => {
    const trimmed = [...line]
    while (trimmed.length > 0 && /^\s+$/.test(trimmed[trimmed.length - 1].text)) trimmed.pop()
    return trimmed
  })
}

function runSvg(run: TextRun, defaultColor: string) {
  const color = run.color ?? defaultColor
  const styles = [
    run.bold ? 'font-weight="700"' : '',
    run.italic ? 'font-style="italic"' : '',
    run.underline ? 'text-decoration="underline"' : '',
  ].filter(Boolean).join(' ')
  return `<tspan fill="${color}"${styles ? ` ${styles}` : ''}>${escapeXml(run.text)}</tspan>`
}

export function buildMapSvg(document: MindMapDocument, includeFooter = true): string {
  const palette = getThemePalette(document.settings.theme)
  const topicLevels = getTopicLevels(document.nodes)
  const nodes: ExportNode[] = document.nodes.map((topic) => {
    const level = topicLevels.get(topic.id) ?? 1
    const width = level === 1 ? 248 : 220
    const lines = wrapText(topic.content, level === 1 ? 27 : 25)
    const minHeight = level === 1 ? 64 : level === 2 ? 56 : 34
    const height = Math.max(minHeight, 16 + Math.max(1, lines.length) * 17)
    return { topic, width, height, lines, level }
  })
  const nodesById = new Map(nodes.map((node) => [node.topic.id, node]))
  const padding = 48
  const minX = Math.min(...nodes.map((node) => node.topic.position.x)) - padding
  const minY = Math.min(...nodes.map((node) => node.topic.position.y)) - padding
  const maxX = Math.max(...nodes.map((node) => node.topic.position.x + node.width)) + padding
  const maxY = Math.max(...nodes.map((node) => node.topic.position.y + node.height)) + padding
  const width = Math.max(640, maxX - minX)
  const height = Math.max(420, maxY - minY)
  const viewBox = `${minX} ${minY} ${width} ${height}`
  const edges = nodes.flatMap(({ topic, width: targetWidth, height: targetHeight }) => {
    if (!topic.parentId) return []
    const parent = nodesById.get(topic.parentId)
    if (!parent) return []
    const horizontal = document.settings.layout !== 'hierarchical'
    const rightward = topic.direction === 1
    const sx = horizontal
      ? parent.topic.position.x + (rightward ? parent.width : 0)
      : parent.topic.position.x + parent.width / 2
    const sy = horizontal
      ? parent.topic.position.y + parent.height / 2
      : parent.topic.position.y + parent.height
    const tx = horizontal
      ? topic.position.x + (rightward ? 0 : targetWidth)
      : topic.position.x + targetWidth / 2
    const ty = horizontal ? topic.position.y + targetHeight / 2 : topic.position.y
    let path: string
    if (document.settings.connectorStyle === 'straight') {
      path = `M ${sx} ${sy} L ${tx} ${ty}`
    } else if (document.settings.connectorStyle === 'elbow') {
      if (horizontal) {
        const midX = (sx + tx) / 2
        path = `M ${sx} ${sy} H ${midX} V ${ty} H ${tx}`
      } else {
        const midY = (sy + ty) / 2
        path = `M ${sx} ${sy} V ${midY} H ${tx} V ${ty}`
      }
    } else if (horizontal) {
      const midX = (sx + tx) / 2
      path = `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ty}, ${tx} ${ty}`
    } else {
      const midY = (sy + ty) / 2
      path = `M ${sx} ${sy} C ${sx} ${midY}, ${tx} ${midY}, ${tx} ${ty}`
    }
    const marker = document.settings.arrowheads ? ' marker-end="url(#arrow)"' : ''
    return `<path d="${path}" fill="none" stroke="${document.settings.connectorColor}" stroke-width="${document.settings.connectorWidth}" stroke-linecap="round" stroke-linejoin="round"${marker}/>`
  }).join('')
  const cornerRadius = {
    rounded: 14,
    pill: 24,
    rectangle: 2,
    soft: 8,
  }[document.settings.nodeShape]
  const svgNodes = nodes.map(({ topic, width: nodeWidth, height: nodeHeight, lines, level }) => {
    const isRoot = level === 1
    const isTextOnly = level >= 3
    const x = topic.position.x
    const y = topic.position.y
    const fill = isRoot ? palette.colors.rootNode : isTextOnly ? 'none' : palette.colors.node
    const textColor = isRoot ? palette.colors.rootText : palette.colors.nodeText
    const textLines = lines.map((line, index) => {
      const text = line.map((run) => runSvg(run, textColor)).join('')
      return `<text x="${x + (isTextOnly ? 0 : 15)}" y="${y + 22 + index * 17}" font-family="Inter, Arial, sans-serif" font-size="${isRoot ? 14 : 12}" dominant-baseline="middle">${text}</text>`
    }).join('')
    const radius = isTextOnly ? 0 : cornerRadius
    const stroke = palette.colors.accent
    const strokeWidth = isTextOnly ? 2 : 1.5
    const lineOnly = isTextOnly
      ? `<path d="M ${x} ${y + nodeHeight} H ${x + nodeWidth}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}"/>`
      : ''
    return `<g class="map-topic" data-topic-id="${escapeXml(topic.id)}" data-level="${level}"><title>${escapeXml(topic.id)}</title><rect x="${x}" y="${y}" width="${nodeWidth}" height="${nodeHeight}" rx="${radius}" fill="${fill}" stroke="${isTextOnly ? 'none' : stroke}" stroke-width="${strokeWidth}"/><rect x="${x}" y="${y}" width="${nodeWidth}" height="${nodeHeight}" rx="${radius}" fill="transparent"/><g>${textLines}</g>${lineOnly}</g>`
  }).join('')
  const arrowDefinition = document.settings.arrowheads
    ? `<marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="strokeWidth"><path d="M1 1 L9 5 L1 9 z" fill="${document.settings.connectorColor}"/></marker>`
    : ''
  const footer = includeFooter
    ? `<text x="${minX + width / 2}" y="${minY + height - 14}" text-anchor="middle" fill="${palette.colors.muted}" font-family="Inter, Arial, sans-serif" font-size="11">${escapeXml(EXPORT_FOOTER)}</text>`
    : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${viewBox}" role="img" aria-label="${escapeXml(document.title)}"><defs>${arrowDefinition}</defs><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${palette.colors.canvas}"/><text x="${minX + 16}" y="${minY + 25}" fill="${palette.colors.muted}" font-family="Inter, Arial, sans-serif" font-size="12">${escapeXml(document.title)}</text><g class="map-edges">${edges}</g><g class="map-nodes">${svgNodes}</g>${footer}</svg>`
}

export function buildInteractiveHtml(document: MindMapDocument): string {
  const svg = buildMapSvg(document, false)
  const title = escapeXml(document.title)
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — Mindloom map</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f6f8;color:#243044;font:14px/1.5 system-ui,sans-serif}.bar{height:56px;display:flex;align-items:center;gap:8px;padding:0 16px;background:#fff;border-bottom:1px solid #e3e7ec}.bar strong{margin-right:auto}.bar button{border:1px solid #dfe4e9;border-radius:7px;background:#fff;padding:6px 10px;color:#344356;cursor:pointer}main{height:calc(100vh - 56px);overflow:hidden;background:#f7f8fb}svg{display:block;width:100%;height:100%;touch-action:none}.map-topic{cursor:pointer;transition:opacity .2s,filter .2s}.map-topic:hover rect:first-of-type{stroke:#267c66;stroke-width:3}.map-topic.is-dimmed{opacity:.18;filter:blur(1px)}.map-topic.is-focused rect:first-of-type{stroke:#267c66;stroke-width:4}.help{position:fixed;right:14px;bottom:12px;padding:6px 9px;border-radius:6px;background:#fff;color:#6c7888;font-size:11px}.footer{position:fixed;left:14px;bottom:12px;color:#6c7888;font-size:11px}
</style></head><body><header class="bar"><strong>${title}</strong><button id="zoom-out" type="button" aria-label="Zoom out">−</button><button id="zoom-in" type="button" aria-label="Zoom in">+</button><button id="reset" type="button">Reset view</button><button id="clear-focus" type="button">Clear focus</button></header><main>${svg}</main><footer class="footer">${escapeXml(EXPORT_FOOTER)}</footer><div class="help">Click a topic to focus · Scroll to zoom · Drag to pan</div>
<script>
const svg=document.querySelector('main svg');const topics=[...svg.querySelectorAll('.map-topic')];const initial=svg.viewBox.baseVal;const base={x:initial.x,y:initial.y,width:initial.width,height:initial.height};let view={...base};let drag=null;
function setView(){svg.setAttribute('viewBox',view.x+' '+view.y+' '+view.width+' '+view.height)}
function focusTopic(topic){topics.forEach(item=>item.classList.toggle('is-dimmed',item!==topic));topic.classList.add('is-focused');const b=topic.getBBox();const pad=100;view={x:b.x-pad,y:b.y-pad,width:Math.max(b.width+pad*2,300),height:Math.max(b.height+pad*2,220)};setView()}
topics.forEach(topic=>topic.addEventListener('click',()=>focusTopic(topic)));
document.querySelector('#clear-focus').addEventListener('click',()=>topics.forEach(item=>item.classList.remove('is-dimmed','is-focused')));
document.querySelector('#zoom-in').addEventListener('click',()=>{view.width*=.8;view.height*=.8;setView()});
document.querySelector('#zoom-out').addEventListener('click',()=>{view.width*=1.25;view.height*=1.25;setView()});
document.querySelector('#reset').addEventListener('click',()=>{view={x:base.x,y:base.y,width:base.width,height:base.height};topics.forEach(item=>item.classList.remove('is-dimmed','is-focused'));setView()});
svg.addEventListener('wheel',event=>{event.preventDefault();const factor=event.deltaY<0?.9:1.1;view.width*=factor;view.height*=factor;setView()},{passive:false});
svg.addEventListener('pointerdown',event=>{if(event.target.closest('.map-topic'))return;drag={x:event.clientX,y:event.clientY,viewX:view.x,viewY:view.y};svg.setPointerCapture(event.pointerId)});
svg.addEventListener('pointermove',event=>{if(!drag)return;const scale=view.width/svg.clientWidth;view.x=drag.viewX-(event.clientX-drag.x)*scale;view.y=drag.viewY-(event.clientY-drag.y)*scale;setView()});
svg.addEventListener('pointerup',()=>drag=null);
</script></body></html>`
}
