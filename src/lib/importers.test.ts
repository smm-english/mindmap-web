import { DOMParser as XmlDomParser } from '@xmldom/xmldom'
import { strToU8, zipSync } from 'fflate'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDefaultMindMap, getTopicLevels, serializeSmm } from './mindmap'
import { importMindMapFile, parseFreeMindMindMap, parseOpmlMindMap } from './importers'

beforeEach(() => {
  Object.defineProperty(globalThis, 'DOMParser', {
    configurable: true,
    value: XmlDomParser,
  })
})

describe('mind map imports', () => {
  it('imports native SMM and JSON documents without losing settings', async () => {
    const native = {
      format: 'mindloom-smm',
      version: 1,
      title: 'Imported',
      settings: { theme: 'nord' },
      nodes: [{
        id: 'root',
        parentId: null,
        position: { x: 0, y: 0 },
        direction: 1,
        content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Root' }] }] },
      }],
    }

    const smm = await importMindMapFile(new File([JSON.stringify(native)], 'map.smm'))
    const json = await importMindMapFile(new File([JSON.stringify(native)], 'map.json'))
    expect(smm.title).toBe('Imported')
    expect(smm.settings.theme).toBe('nord')
    expect(json.nodes[0].content).toEqual(smm.nodes[0].content)
  })

  it('imports Markdown lists and nested FreeMind and OPML outlines', async () => {
    const markdown = await importMindMapFile(new File([
      '# Lesson map\n\n- Root\n  - Child\n    - Grandchild\n',
    ], 'lesson.md'))
    expect(markdown.title).toBe('Lesson map')
    expect([...getTopicLevels(markdown.nodes).values()]).toEqual([1, 2, 3])

    const freemind = parseFreeMindMindMap(
      '<map><node TEXT="Root"><node TEXT="Child"><node TEXT="Note"/></node></node></map>',
      'FreeMind',
    )
    expect([...getTopicLevels(freemind.nodes).values()]).toEqual([1, 2, 3])

    const opml = parseOpmlMindMap(
      '<opml><head><title>Outline</title></head><body><outline text="Root"><outline text="Child"/></outline></body></opml>',
      'OPML',
    )
    expect(opml.title).toBe('Outline')
    expect([...getTopicLevels(opml.nodes).values()]).toEqual([1, 2])
  })

  it('imports a modern XMind archive and reports unsupported SMM versions', async () => {
    const content = [{
      class: 'sheet',
      title: 'XMind sheet',
      rootTopic: {
        class: 'topic',
        title: 'Root',
        children: { attached: [{ class: 'topic', title: 'Child' }] },
      },
    }]
    const archive = zipSync({ 'content.json': strToU8(JSON.stringify(content)) })
    const xmind = await importMindMapFile(new File([archive], 'lesson.xmind'))
    expect(xmind.title).toBe('XMind sheet')
    expect([...getTopicLevels(xmind.nodes).values()]).toEqual([1, 2])

    const legacyArchive = zipSync({
      'content.xml': strToU8(
        '<xmap-content><sheet><title>Legacy sheet</title><topic><title>Root</title><children><topics type="attached"><topic><title>Child</title><children><topics type="attached"><topic><title>Note</title></topic></topics></children></topic></topics></children></topic></sheet></xmap-content>',
      ),
    })
    const legacyXmind = await importMindMapFile(new File([legacyArchive], 'legacy.xmind'))
    expect(legacyXmind.title).toBe('Legacy sheet')
    expect([...getTopicLevels(legacyXmind.nodes).values()]).toEqual([1, 2, 3])

    const unsupported = importMindMapFile(new File([
      JSON.stringify({ format: 'mindloom-smm', version: 2 }),
    ], 'future.smm'))
    await expect(unsupported).rejects.toThrow('not a supported Mindloom project')
  })

  it('round-trips an exported Mindloom SMM file', async () => {
    const original = createDefaultMindMap()
    const restored = await importMindMapFile(
      new File([serializeSmm(original)], 'mindloom.smm'),
    )
    expect(restored).toEqual(original)
  })
})
