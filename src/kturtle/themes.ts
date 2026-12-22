export type ThemeId =
  | 'breeze-light'
  | 'breeze-dark'
  | 'solarized-light'
  | 'nord'
  | 'dracula'
  | 'monokai'
  | 'high-contrast';

export type EditorFontFamily = 'ibm-plex' | 'system-mono' | 'sans';

export interface KTurtleTheme {
  id: ThemeId;
  label: string;
  isDark: boolean;
  swatches: [string, string, string];
  // Chrome & window colors
  appBg: string;
  barBg: string;
  barBorder: string;
  titleFrom: string;
  titleTo: string;
  titleBorder: string;
  text: string;
  mutedText: string;
  border: string;
  divider: string;
  accent: string;
  accentHover: string;
  accentText: string;
  accentSoft: string;
  accentBorder: string;
  buttonBg: string;
  buttonHover: string;
  toggledBg: string;
  toggledBorder: string;
  popoverBg: string;
  hoverBg: string;
  rowHoverBg: string;
  rowActiveBg: string;
  errorBg: string;
  errorBorder: string;
  errorText: string;
  dangerText: string;
  dangerHoverBg: string;
  canvasBackdrop: string;
  // Editor colors
  editorBg: string;
  gutterBg: string;
  gutterText: string;
  caret: string;
  selection: string;
  execLineBg: string;
  execGutterBg: string;
  execGutterText: string;
  errLineBg: string;
  errGutterBg: string;
  errGutterText: string;
  // Syntax highlighting colors
  tokens: {
    keyword: string;
    logicalOp: string;
    command: string;
    number: string;
    string: string;
    variable: string;
    comment: string;
    comparison: string;
    assign: string;
    operator: string;
    brace: string;
    punctuation: string;
    plain: string;
  };
}

export const EDITOR_FONT_OPTIONS: {
  id: EditorFontFamily;
  label: string;
  stack: string;
}[] = [
  {
    id: 'ibm-plex',
    label: 'IBM Plex Mono',
    stack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  {
    id: 'system-mono',
    label: 'System Mono',
    stack: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  },
  {
    id: 'sans',
    label: 'Noto Sans',
    stack: '"Noto Sans", system-ui, -apple-system, sans-serif',
  },
];

export function resolveEditorFont(family: EditorFontFamily): string {
  return (
    EDITOR_FONT_OPTIONS.find((opt) => opt.id === family)?.stack ||
    EDITOR_FONT_OPTIONS[0].stack
  );
}

export const APP_FONT_MIN = 9;
export const APP_FONT_MAX = 24;
export const APP_FONT_DEFAULT = 12;

export const APP_FONT_PRESETS: { size: number; label: string }[] = [
  { size: 9, label: '75%' },
  { size: 10, label: '83%' },
  { size: 11, label: '92%' },
  { size: 12, label: '100%' },
  { size: 14, label: '117%' },
  { size: 16, label: '133%' },
  { size: 18, label: '150%' },
  { size: 21, label: '175%' },
  { size: 24, label: '200%' },
];

export function clampAppFontSize(raw: number): number {
  return Math.max(APP_FONT_MIN, Math.min(APP_FONT_MAX, Math.round(raw)));
}

export function fontScalePercent(size: number): number {
  return Math.round((clampAppFontSize(size) / APP_FONT_DEFAULT) * 100);
}

export const THEMES: KTurtleTheme[] = [
  {
    id: 'breeze-light',
    label: 'Breeze Light',
    isDark: false,
    swatches: ['#eff0f1', '#fcfcfc', '#3daee9'],
    appBg: '#eff0f1',
    barBg: '#eff0f1',
    barBorder: '#cfd3d6',
    titleFrom: 'rgba(255, 255, 255, 0.84)',
    titleTo: 'rgba(230, 234, 238, 0.78)',
    titleBorder: 'rgba(199, 205, 211, 0.85)',
    text: '#232629',
    mutedText: '#5a6066',
    border: '#c5c9cc',
    divider: '#cfd3d6',
    accent: '#3daee9',
    accentHover: '#31a0db',
    accentText: '#154c73',
    accentSoft: '#e3f2fd',
    accentBorder: '#9cc9ea',
    buttonBg: '#fcfcfc',
    buttonHover: 'rgba(61, 174, 233, 0.16)',
    toggledBg: '#dce3e8',
    toggledBorder: '#b4bec5',
    popoverBg: 'rgba(252, 252, 252, 0.98)',
    hoverBg: '#3daee9',
    rowHoverBg: '#f4f6f8',
    rowActiveBg: 'rgba(227, 242, 253, 0.75)',
    errorBg: '#f8d7da',
    errorBorder: '#e5b3b8',
    errorText: '#721c24',
    dangerText: '#a80000',
    dangerHoverBg: '#f8d7da',
    canvasBackdrop: '#e7e9eb',
    editorBg: '#fcfcfc',
    gutterBg: '#f0f1f2',
    gutterText: '#7f8c8d',
    caret: '#232629',
    selection: 'rgba(61, 174, 233, 0.35)',
    execLineBg: '#dff1fd',
    execGutterBg: '#cfe8fa',
    execGutterText: '#1d5b85',
    errLineBg: '#fce8e6',
    errGutterBg: '#f8d7da',
    errGutterText: '#a80000',
    tokens: {
      keyword: '#111111',
      logicalOp: '#b400b4',
      command: '#00008b',
      number: '#8b0000',
      string: '#c40000',
      variable: '#8b008b',
      comment: '#787d82',
      comparison: '#4050e8',
      assign: '#111111',
      operator: '#505559',
      brace: '#006400',
      punctuation: '#31363b',
      plain: '#232629',
    },
  },
  {
    id: 'breeze-dark',
    label: 'Breeze Dark',
    isDark: true,
    swatches: ['#202326', '#1b1e20', '#3daee9'],
    appBg: '#202326',
    barBg: '#2a2e32',
    barBorder: '#3d4247',
    titleFrom: 'rgba(52, 58, 64, 0.88)',
    titleTo: 'rgba(38, 42, 46, 0.88)',
    titleBorder: 'rgba(69, 75, 82, 0.85)',
    text: '#eff0f1',
    mutedText: '#a3abb2',
    border: '#3d4247',
    divider: '#454b52',
    accent: '#3daee9',
    accentHover: '#31a0db',
    accentText: '#6cb6ff',
    accentSoft: '#1c4b6e',
    accentBorder: 'rgba(61, 174, 233, 0.5)',
    buttonBg: '#31363b',
    buttonHover: 'rgba(61, 174, 233, 0.22)',
    toggledBg: '#3b4249',
    toggledBorder: '#535c66',
    popoverBg: 'rgba(42, 46, 50, 0.98)',
    hoverBg: '#3daee9',
    rowHoverBg: '#25292e',
    rowActiveBg: '#1c3d57',
    errorBg: '#5c262b',
    errorBorder: '#7a3339',
    errorText: '#ffd4d8',
    dangerText: '#ff8f98',
    dangerHoverBg: '#5c262b',
    canvasBackdrop: '#171a1c',
    editorBg: '#1b1e20',
    gutterBg: '#232629',
    gutterText: '#7f8c8d',
    caret: '#eff0f1',
    selection: 'rgba(61, 174, 233, 0.35)',
    execLineBg: '#1c3d57',
    execGutterBg: '#1c4b6e',
    execGutterText: '#9bd6ff',
    errLineBg: '#4b1f23',
    errGutterBg: '#5c262b',
    errGutterText: '#ffb3b8',
    tokens: {
      keyword: '#f0f3f5',
      logicalOp: '#e07ee0',
      command: '#6cb6ff',
      number: '#f6a168',
      string: '#f47c7c',
      variable: '#c995ff',
      comment: '#7f8c8d',
      comparison: '#89a5ff',
      assign: '#eff0f1',
      operator: '#b6bec4',
      brace: '#68d391',
      punctuation: '#cfd4d8',
      plain: '#eff0f1',
    },
  },
  {
    id: 'solarized-light',
    label: 'Solarized Light',
    isDark: false,
    swatches: ['#eee8d5', '#fdf6e3', '#268bd2'],
    appBg: '#eee8d5',
    barBg: '#eee8d5',
    barBorder: '#d3cbb8',
    titleFrom: 'rgba(253, 246, 227, 0.92)',
    titleTo: 'rgba(238, 232, 213, 0.88)',
    titleBorder: 'rgba(205, 196, 174, 0.9)',
    text: '#586e75',
    mutedText: '#657b83',
    border: '#d3cbb8',
    divider: '#c9c0aa',
    accent: '#268bd2',
    accentHover: '#1f76b5',
    accentText: '#1b6496',
    accentSoft: '#dceaf2',
    accentBorder: '#9ec4dc',
    buttonBg: '#fdf6e3',
    buttonHover: 'rgba(38, 139, 210, 0.14)',
    toggledBg: '#dfd7bf',
    toggledBorder: '#c2b99f',
    popoverBg: 'rgba(253, 246, 227, 0.98)',
    hoverBg: '#268bd2',
    rowHoverBg: '#f3ecd8',
    rowActiveBg: '#dceaf2',
    errorBg: '#f6d8d5',
    errorBorder: '#e2b1ac',
    errorText: '#8c1d18',
    dangerText: '#dc322f',
    dangerHoverBg: '#f6d8d5',
    canvasBackdrop: '#e4decb',
    editorBg: '#fdf6e3',
    gutterBg: '#eee8d5',
    gutterText: '#93a1a1',
    caret: '#073642',
    selection: 'rgba(38, 139, 210, 0.25)',
    execLineBg: '#e4eef0',
    execGutterBg: '#d4e4e8',
    execGutterText: '#268bd2',
    errLineBg: '#fae5e2',
    errGutterBg: '#f2d3cf',
    errGutterText: '#dc322f',
    tokens: {
      keyword: '#859900',
      logicalOp: '#d33682',
      command: '#268bd2',
      number: '#cb4b16',
      string: '#2aa198',
      variable: '#6c71c4',
      comment: '#93a1a1',
      comparison: '#b58900',
      assign: '#586e75',
      operator: '#657b83',
      brace: '#859900',
      punctuation: '#586e75',
      plain: '#586e75',
    },
  },
  {
    id: 'nord',
    label: 'Nord',
    isDark: true,
    swatches: ['#2e3440', '#242933', '#88c0d0'],
    appBg: '#2e3440',
    barBg: '#3b4252',
    barBorder: '#434c5e',
    titleFrom: 'rgba(67, 76, 94, 0.9)',
    titleTo: 'rgba(46, 52, 64, 0.92)',
    titleBorder: 'rgba(76, 86, 106, 0.85)',
    text: '#eceff4',
    mutedText: '#adb6c4',
    border: '#434c5e',
    divider: '#4c566a',
    accent: '#88c0d0',
    accentHover: '#70afc2',
    accentText: '#88c0d0',
    accentSoft: '#3a5060',
    accentBorder: 'rgba(136, 192, 208, 0.5)',
    buttonBg: '#434c5e',
    buttonHover: 'rgba(136, 192, 208, 0.2)',
    toggledBg: '#4c566a',
    toggledBorder: '#616e88',
    popoverBg: 'rgba(59, 66, 82, 0.98)',
    hoverBg: '#5e81ac',
    rowHoverBg: '#353c4a',
    rowActiveBg: '#3a5060',
    errorBg: '#5d3238',
    errorBorder: '#bf616a',
    errorText: '#ffd7dc',
    dangerText: '#e08991',
    dangerHoverBg: '#5d3238',
    canvasBackdrop: '#20252d',
    editorBg: '#242933',
    gutterBg: '#2e3440',
    gutterText: '#6f7c94',
    caret: '#eceff4',
    selection: 'rgba(136, 192, 208, 0.3)',
    execLineBg: '#34475a',
    execGutterBg: '#3e566e',
    execGutterText: '#88c0d0',
    errLineBg: '#492a30',
    errGutterBg: '#5d3238',
    errGutterText: '#f0a6ad',
    tokens: {
      keyword: '#81a1c1',
      logicalOp: '#b48ead',
      command: '#88c0d0',
      number: '#b48ead',
      string: '#a3be8c',
      variable: '#d08770',
      comment: '#6b7a94',
      comparison: '#ebcb8b',
      assign: '#eceff4',
      operator: '#81a1c1',
      brace: '#a3be8c',
      punctuation: '#d8dee9',
      plain: '#eceff4',
    },
  },
  {
    id: 'dracula',
    label: 'Dracula',
    isDark: true,
    swatches: ['#282a36', '#1e2029', '#bd93f9'],
    appBg: '#282a36',
    barBg: '#343746',
    barBorder: '#44475a',
    titleFrom: 'rgba(58, 61, 79, 0.92)',
    titleTo: 'rgba(40, 42, 54, 0.94)',
    titleBorder: 'rgba(68, 71, 90, 0.9)',
    text: '#f8f8f2',
    mutedText: '#a8aeca',
    border: '#44475a',
    divider: '#50536a',
    accent: '#bd93f9',
    accentHover: '#a97bf5',
    accentText: '#bd93f9',
    accentSoft: '#433860',
    accentBorder: 'rgba(189, 147, 249, 0.5)',
    buttonBg: '#44475a',
    buttonHover: 'rgba(189, 147, 249, 0.22)',
    toggledBg: '#4d5168',
    toggledBorder: '#696e8c',
    popoverBg: 'rgba(44, 46, 58, 0.98)',
    hoverBg: '#6272a4',
    rowHoverBg: '#313442',
    rowActiveBg: '#433860',
    errorBg: '#5e2936',
    errorBorder: '#ff5555',
    errorText: '#ffd4d8',
    dangerText: '#ff8a8a',
    dangerHoverBg: '#5e2936',
    canvasBackdrop: '#181920',
    editorBg: '#1e2029',
    gutterBg: '#282a36',
    gutterText: '#6272a4',
    caret: '#f8f8f2',
    selection: 'rgba(189, 147, 249, 0.32)',
    execLineBg: '#383254',
    execGutterBg: '#463e6a',
    execGutterText: '#bd93f9',
    errLineBg: '#4c212c',
    errGutterBg: '#5e2936',
    errGutterText: '#ff8a8a',
    tokens: {
      keyword: '#ff79c6',
      logicalOp: '#ff79c6',
      command: '#8be9fd',
      number: '#bd93f9',
      string: '#f1fa8c',
      variable: '#ffb86c',
      comment: '#6272a4',
      comparison: '#ff79c6',
      assign: '#f8f8f2',
      operator: '#ff79c6',
      brace: '#50fa7b',
      punctuation: '#f8f8f2',
      plain: '#f8f8f2',
    },
  },
  {
    id: 'monokai',
    label: 'Monokai',
    isDark: true,
    swatches: ['#272822', '#1e1f1c', '#a6e22e'],
    appBg: '#272822',
    barBg: '#32332c',
    barBorder: '#45463d',
    titleFrom: 'rgba(58, 59, 51, 0.92)',
    titleTo: 'rgba(39, 40, 34, 0.94)',
    titleBorder: 'rgba(73, 72, 62, 0.9)',
    text: '#f8f8f2',
    mutedText: '#a59f85',
    border: '#45463d',
    divider: '#4e5044',
    accent: '#a6e22e',
    accentHover: '#8ec722',
    accentText: '#a6e22e',
    accentSoft: '#3d4a26',
    accentBorder: 'rgba(166, 226, 46, 0.45)',
    buttonBg: '#3e3f37',
    buttonHover: 'rgba(166, 226, 46, 0.18)',
    toggledBg: '#494a40',
    toggledBorder: '#656657',
    popoverBg: 'rgba(42, 43, 37, 0.98)',
    hoverBg: '#4f5d2b',
    rowHoverBg: '#2f3029',
    rowActiveBg: '#3d4a26',
    errorBg: '#5e2336',
    errorBorder: '#f92672',
    errorText: '#ffd4e2',
    dangerText: '#ff6ea1',
    dangerHoverBg: '#5e2336',
    canvasBackdrop: '#181915',
    editorBg: '#1e1f1c',
    gutterBg: '#272822',
    gutterText: '#75715e',
    caret: '#f8f8f2',
    selection: 'rgba(166, 226, 46, 0.28)',
    execLineBg: '#363b2a',
    execGutterBg: '#424931',
    execGutterText: '#a6e22e',
    errLineBg: '#4b1c2c',
    errGutterBg: '#5e2336',
    errGutterText: '#ff7aa8',
    tokens: {
      keyword: '#f92672',
      logicalOp: '#f92672',
      command: '#66d9ef',
      number: '#ae81ff',
      string: '#e6db74',
      variable: '#fd971f',
      comment: '#75715e',
      comparison: '#f92672',
      assign: '#f8f8f2',
      operator: '#f92672',
      brace: '#a6e22e',
      punctuation: '#f8f8f2',
      plain: '#f8f8f2',
    },
  },
  {
    id: 'high-contrast',
    label: 'High Contrast',
    isDark: true,
    swatches: ['#000000', '#0b0b0c', '#00e5ff'],
    appBg: '#000000',
    barBg: '#111114',
    barBorder: '#44444a',
    titleFrom: 'rgba(22, 22, 26, 0.96)',
    titleTo: 'rgba(10, 10, 12, 0.96)',
    titleBorder: '#52525a',
    text: '#ffffff',
    mutedText: '#d0d0d8',
    border: '#52525a',
    divider: '#60606a',
    accent: '#00e5ff',
    accentHover: '#00c8e0',
    accentText: '#00e5ff',
    accentSoft: '#003a45',
    accentBorder: '#00e5ff',
    buttonBg: '#1b1b20',
    buttonHover: 'rgba(0, 229, 255, 0.25)',
    toggledBg: '#004856',
    toggledBorder: '#00e5ff',
    popoverBg: 'rgba(14, 14, 18, 0.99)',
    hoverBg: '#008ea3',
    rowHoverBg: '#1a1a22',
    rowActiveBg: '#003a45',
    errorBg: '#660011',
    errorBorder: '#ff4d6d',
    errorText: '#ffffff',
    dangerText: '#ff6b81',
    dangerHoverBg: '#660011',
    canvasBackdrop: '#050506',
    editorBg: '#0b0b0c',
    gutterBg: '#111114',
    gutterText: '#a8a8b3',
    caret: '#00e5ff',
    selection: 'rgba(0, 229, 255, 0.35)',
    execLineBg: '#002c36',
    execGutterBg: '#004452',
    execGutterText: '#00e5ff',
    errLineBg: '#4d000d',
    errGutterBg: '#660011',
    errGutterText: '#ff8fa3',
    tokens: {
      keyword: '#ffd600',
      logicalOp: '#ff80ab',
      command: '#00e5ff',
      number: '#ffab40',
      string: '#69f0ae',
      variable: '#ea80fc',
      comment: '#9e9ea8',
      comparison: '#82b1ff',
      assign: '#ffffff',
      operator: '#ffff00',
      brace: '#76ff03',
      punctuation: '#ffffff',
      plain: '#ffffff',
    },
  },
];

export function normalizeThemeId(raw?: string | null): ThemeId {
  if (!raw) return 'breeze-light';
  if (raw === 'light') return 'breeze-light';
  if (raw === 'dark') return 'breeze-dark';
  const match = THEMES.find((t) => t.id === raw);
  return match ? match.id : 'breeze-light';
}

export function getTheme(id?: string | null): KTurtleTheme {
  const normalized = normalizeThemeId(id);
  return THEMES.find((t) => t.id === normalized) || THEMES[0];
}
