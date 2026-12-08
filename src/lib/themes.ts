import type { ThemeId } from './mindmap'

export type ThemePalette = {
  id: ThemeId
  name: string
  category: 'Light' | 'Dark'
  description: string
  colors: {
    app: string
    panel: string
    canvas: string
    text: string
    muted: string
    border: string
    accent: string
    accentSoft: string
    node: string
    nodeText: string
    rootNode: string
    rootText: string
    edge: string
  }
}

export const themePalettes: ThemePalette[] = [
  {
    id: 'classic',
    name: 'Classic',
    category: 'Light',
    description: 'Clean, balanced, familiar',
    colors: {
      app: '#f5f7f8', panel: '#ffffff', canvas: '#f7f8fb', text: '#233044',
      muted: '#7d8999', border: '#e4e9ed', accent: '#267c66', accentSoft: '#eaf4ef',
      node: '#ffffff', nodeText: '#344356', rootNode: '#287d67', rootText: '#ffffff',
      edge: '#b7c5c6',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    category: 'Light',
    description: 'Warm, soft, low contrast',
    colors: {
      app: '#f4f0e8', panel: '#fffdf8', canvas: '#f7f3eb', text: '#3e3933',
      muted: '#898075', border: '#e6ded1', accent: '#967342', accentSoft: '#f4ead7',
      node: '#fffdf8', nodeText: '#403a32', rootNode: '#957447', rootText: '#fffdf8',
      edge: '#b7a88f',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    category: 'Dark',
    description: 'Quiet dark workspace',
    colors: {
      app: '#171b22', panel: '#1e242d', canvas: '#171b22', text: '#e6edf3',
      muted: '#99a6b5', border: '#303947', accent: '#62b6a1', accentSoft: '#243c3b',
      node: '#252d38', nodeText: '#e6edf3', rootNode: '#286e61', rootText: '#f5fffb',
      edge: '#607c7b',
    },
  },
  {
    id: 'nord',
    name: 'Nord',
    category: 'Dark',
    description: 'Cool arctic blues',
    colors: {
      app: '#2e3440', panel: '#3b4252', canvas: '#2e3440', text: '#eceff4',
      muted: '#aab4c4', border: '#4c566a', accent: '#88c0d0', accentSoft: '#3b5360',
      node: '#3b4252', nodeText: '#eceff4', rootNode: '#5e81ac', rootText: '#ffffff',
      edge: '#81a1c1',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    category: 'Dark',
    description: 'Vivid purple and rose',
    colors: {
      app: '#282a36', panel: '#21222c', canvas: '#282a36', text: '#f8f8f2',
      muted: '#b7b7c9', border: '#44475a', accent: '#bd93f9', accentSoft: '#3b3155',
      node: '#343746', nodeText: '#f8f8f2', rootNode: '#7953aa', rootText: '#ffffff',
      edge: '#8b83a8',
    },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    category: 'Dark',
    description: 'Pastel accents on mocha',
    colors: {
      app: '#1e1e2e', panel: '#181825', canvas: '#1e1e2e', text: '#cdd6f4',
      muted: '#a6adc8', border: '#313244', accent: '#cba6f7', accentSoft: '#302a43',
      node: '#313244', nodeText: '#cdd6f4', rootNode: '#7054a0', rootText: '#f5efff',
      edge: '#777b99',
    },
  },
  {
    id: 'catppuccin-latte',
    name: 'Catppuccin Latte',
    category: 'Light',
    description: 'Gentle pastel light',
    colors: {
      app: '#eff1f5', panel: '#e6e9ef', canvas: '#eff1f5', text: '#4c4f69',
      muted: '#7c7f93', border: '#ccd0da', accent: '#8839ef', accentSoft: '#e8dafa',
      node: '#e6e9ef', nodeText: '#4c4f69', rootNode: '#8839ef', rootText: '#ffffff',
      edge: '#9a91aa',
    },
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    category: 'Light',
    description: 'Classic warm precision',
    colors: {
      app: '#fdf6e3', panel: '#eee8d5', canvas: '#fdf6e3', text: '#586e75',
      muted: '#839496', border: '#d8d1bd', accent: '#268bd2', accentSoft: '#dcecf6',
      node: '#eee8d5', nodeText: '#586e75', rootNode: '#268bd2', rootText: '#ffffff',
      edge: '#93a1a1',
    },
  },
  {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    category: 'Dark',
    description: 'Deep teal, soft contrast',
    colors: {
      app: '#002b36', panel: '#073642', canvas: '#002b36', text: '#eee8d5',
      muted: '#93a1a1', border: '#164550', accent: '#2aa198', accentSoft: '#124c50',
      node: '#073642', nodeText: '#eee8d5', rootNode: '#2aa198', rootText: '#002b36',
      edge: '#657b83',
    },
  },
]

export function getThemePalette(id: ThemeId): ThemePalette {
  return themePalettes.find((palette) => palette.id === id) ?? themePalettes[0]
}
