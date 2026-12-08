export type CanvasKeyAction =
  | { type: 'add-child' }
  | { type: 'navigate-selection'; direction: 'left' | 'right' | 'up' | 'down' }
  | { type: 'delete-selected' }
  | { type: 'presentation-step'; direction: -1 | 1 }
  | { type: 'exit-presentation' }
  | { type: 'stop-editing' }

export function resolveCanvasKeyAction(
  key: string,
  options: {
    editable: boolean
    editing: boolean
    hasSelection: boolean
    modified: boolean
    presentationMode: boolean
    shiftKey: boolean
  },
): CanvasKeyAction | null {
  if (key === 'Escape' && options.presentationMode) {
    return { type: 'exit-presentation' }
  }
  if (key === 'Escape' && options.editing) return { type: 'stop-editing' }
  if (key === 'Tab' && !options.shiftKey && !options.modified) {
    return { type: 'add-child' }
  }
  if (key === 'Delete' && options.hasSelection && !options.editable && !options.modified) {
    return { type: 'delete-selected' }
  }
  if (
    options.editable ||
    options.modified ||
    !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)
  ) {
    return null
  }

  if (options.presentationMode) {
    const direction = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1
    return { type: 'presentation-step', direction }
  }
  const direction = key === 'ArrowLeft' ? 'left'
    : key === 'ArrowRight' ? 'right'
      : key === 'ArrowUp' ? 'up' : 'down'
  return {
    type: 'navigate-selection',
    direction,
  }
}
