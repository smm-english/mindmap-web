import { describe, expect, it } from 'vitest'
import {
  addChildTopic,
  autoArrangeTopics,
  createDefaultMindMap,
  DEFAULT_MAP_SETTINGS,
  documentToMarkdown,
  EXPORT_FOOTER,
  findDirectionalTopic,
  getTopicLevels,
  parseMindMap,
  removeTopicAndDescendants,
  serializeJson,
  serializeSmm,
  type MindMapDocument,
} from './mindmap'
import { buildInteractiveHtml, buildMapSvg } from './exporters'

describe('mind map document helpers', () => {
  it('adds a child on its parent branch and keeps it removable as a subtree', () => {
    const initial = createDefaultMindMap()
    expect(removeTopicAndDescendants(initial.nodes, 'topic-root')).toEqual(initial.nodes)
    const withChild = addChildTopic(initial.nodes, 'topic-capture', 'topic-detail')
    const child = withChild.find((topic) => topic.id === 'topic-detail')

    expect(child?.parentId).toBe('topic-capture')
    expect(child?.direction).toBe(1)
    expect(child?.position.x).toBe(590)

    const withGrandchild = addChildTopic(withChild, 'topic-detail', 'topic-note')
    const afterRemoval = removeTopicAndDescendants(withGrandchild, 'topic-capture')
    expect(afterRemoval.map((topic) => topic.id)).not.toContain('topic-detail')
    expect(afterRemoval.map((topic) => topic.id)).not.toContain('topic-note')
    expect(afterRemoval.map((topic) => topic.id)).toContain('topic-root')
  })

  it('round-trips saved content including inline formatting marks', () => {
    const document = createDefaultMindMap()
    document.nodes[1].content = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'important',
              marks: [
                { type: 'bold' },
                { type: 'italic' },
                { type: 'underline' },
                { type: 'textStyle', attrs: { color: '#dc5a49' } },
              ],
            },
          ],
        },
      ],
    }

    const restored = parseMindMap(JSON.stringify(document))
    expect(restored.nodes[1].content).toEqual(document.nodes[1].content)
  })

  it('exports inline bold, italics, underline, and text color to readable Markdown', () => {
    const document: MindMapDocument = {
      title: 'Planning',
      settings: { ...DEFAULT_MAP_SETTINGS },
      nodes: [
        {
          id: 'root',
          parentId: null,
          position: { x: 0, y: 0 },
          direction: 1,
          content: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  {
                    type: 'text',
                    text: 'important',
                    marks: [
                      { type: 'bold' },
                      { type: 'italic' },
                      { type: 'underline' },
                      { type: 'textStyle', attrs: { color: '#dc5a49' } },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    }

    const markdown = documentToMarkdown(document)
    expect(markdown).toContain('<span style="color: #dc5a49"><u>***important***</u></span>')
    expect(markdown).toContain(`<sub>${EXPORT_FOOTER}</sub>`)
  })

  it('finds topic depth and the nearest topic in an arrow direction', () => {
    const topics = createDefaultMindMap().nodes
    const child = addChildTopic(topics, 'topic-capture', 'topic-detail')
    const levels = getTopicLevels(child)

    expect(levels.get('topic-root')).toBe(1)
    expect(levels.get('topic-capture')).toBe(2)
    expect(levels.get('topic-detail')).toBe(3)
    expect(findDirectionalTopic(child, 'topic-root', 'left')).toBe('topic-connect')
    expect(findDirectionalTopic(child, 'topic-root', 'up')).toBe('topic-capture')
  })

  it('auto-arranges the map in each supported direction', () => {
    const topics = createDefaultMindMap().nodes
    const right = autoArrangeTopics(topics, 'right')
    const left = autoArrangeTopics(topics, 'left')
    const both = autoArrangeTopics(topics, 'both')
    const timeline = autoArrangeTopics(topics, 'timeline')
    const hierarchy = autoArrangeTopics(topics, 'hierarchical')

    expect(right.filter((topic) => topic.parentId).every((topic) => topic.position.x > 0)).toBe(true)
    expect(left.filter((topic) => topic.parentId).every((topic) => topic.position.x < 0)).toBe(true)
    expect(new Set(both.filter((topic) => topic.parentId).map((topic) => topic.direction))).toEqual(new Set([-1, 1]))
    expect(timeline.find((topic) => topic.id === 'topic-capture')?.position.x).toBe(350)
    expect(hierarchy.find((topic) => topic.id === 'topic-capture')?.position.y).toBeGreaterThan(0)
  })

  it('normalizes legacy documents and serializes the native SMM envelope', () => {
    const { settings, ...legacyDocument } = createDefaultMindMap()
    expect(settings).toEqual(DEFAULT_MAP_SETTINGS)
    const restored = parseMindMap(JSON.stringify(legacyDocument))
    expect(restored.settings).toEqual(DEFAULT_MAP_SETTINGS)

    const smmFile = JSON.parse(serializeSmm(restored))
    expect(smmFile).toMatchObject({ format: 'mindloom-smm', version: 1, footer: EXPORT_FOOTER })
    expect(smmFile.nodes).toEqual(restored.nodes)
    expect(JSON.parse(serializeJson(restored))).toMatchObject({ footer: EXPORT_FOOTER })
  })

  it('exports styled maps as vector SVG and a self-contained interactive page', () => {
    const document = createDefaultMindMap()
    const withGrandchild = addChildTopic(
      addChildTopic(document.nodes, 'topic-capture', 'topic-detail'),
      'topic-detail',
      'topic-note',
    )
    document.nodes = withGrandchild
    document.nodes[1].content = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'italic text', marks: [{ type: 'italic' }] }],
        },
      ],
    }
    document.settings = {
      ...DEFAULT_MAP_SETTINGS,
      arrowheads: true,
      connectorColor: '#dc5a49',
      connectorStyle: 'elbow',
    }
    const svg = buildMapSvg(document)
    const html = buildInteractiveHtml(document)

    expect(svg).toContain('marker-end="url(#arrow)"')
    expect(svg).toContain('stroke="#dc5a49"')
    expect(svg).toContain('data-level="3"')
    expect(svg).toContain('fill="none" stroke="none"')
    expect(svg).toContain('font-style="italic"')
    expect(svg).toContain(EXPORT_FOOTER)
    expect(html).toContain('Click a topic to focus')
    expect(html).toContain(`<footer class="footer">${EXPORT_FOOTER}</footer>`)
    expect([...html.matchAll(new RegExp(EXPORT_FOOTER, 'g'))]).toHaveLength(1)
    expect(html).toContain('pointermove')
  })
})
