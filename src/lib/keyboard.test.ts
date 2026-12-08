import { describe, expect, it } from 'vitest'
import { resolveCanvasKeyAction } from './keyboard'

describe('canvas keyboard shortcuts', () => {
  const idle = {
    editable: false,
    editing: false,
    hasSelection: false,
    modified: false,
    presentationMode: false,
    shiftKey: false,
  }

  it('uses Tab to create children but leaves Shift+Tab alone', () => {
    expect(resolveCanvasKeyAction('Tab', idle)).toEqual({ type: 'add-child' })
    expect(resolveCanvasKeyAction('Tab', { ...idle, shiftKey: true })).toBeNull()
  })

  it('navigates between topics with arrows unless text is being edited', () => {
    expect(resolveCanvasKeyAction('ArrowRight', idle)).toEqual({
      type: 'navigate-selection',
      direction: 'right',
    })
    expect(resolveCanvasKeyAction('ArrowDown', { ...idle, editable: true })).toBeNull()
  })

  it('deletes a selected topic and exits editing with Escape', () => {
    expect(resolveCanvasKeyAction('Delete', { ...idle, hasSelection: true })).toEqual({
      type: 'delete-selected',
    })
    expect(resolveCanvasKeyAction('Delete', { ...idle, editable: true, hasSelection: true })).toBeNull()
    expect(resolveCanvasKeyAction('Escape', { ...idle, editing: true })).toEqual({
      type: 'stop-editing',
    })
  })

  it('steps through topics with arrows and exits focus with Escape', () => {
    const presenting = { ...idle, presentationMode: true }
    expect(resolveCanvasKeyAction('ArrowLeft', presenting)).toEqual({
      type: 'presentation-step',
      direction: -1,
    })
    expect(resolveCanvasKeyAction('ArrowDown', presenting)).toEqual({
      type: 'presentation-step',
      direction: 1,
    })
    expect(resolveCanvasKeyAction('Escape', presenting)).toEqual({
      type: 'exit-presentation',
    })
  })
})
