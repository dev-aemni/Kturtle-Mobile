export type ShortcutActionId =
  | 'file_new'
  | 'file_open'
  | 'file_save'
  | 'file_save_as'
  | 'edit_undo'
  | 'edit_redo'
  | 'edit_find'
  | 'edit_find_next'
  | 'edit_find_prev'
  | 'edit_replace'
  | 'edit_comment'
  | 'edit_overwrite'
  | 'canvas_toggle'
  | 'canvas_fullscreen'
  | 'run_start'
  | 'run_pause'
  | 'run_abort'
  | 'tools_editor'
  | 'tools_inspector'
  | 'tools_console'
  | 'tools_direction'
  | 'tools_color'
  | 'settings_line_numbers'
  | 'help_context';

export interface ShortcutActionMeta {
  id: ShortcutActionId;
  label: string;
  category: string;
  defaultBinding: string;
}

export const SHORTCUT_ACTIONS: ShortcutActionMeta[] = [
  { id: 'file_new', label: 'New', category: 'File', defaultBinding: 'Ctrl+N' },
  { id: 'file_open', label: 'Saved Projects / Open', category: 'File', defaultBinding: 'Ctrl+O' },
  { id: 'file_save', label: 'Save', category: 'File', defaultBinding: 'Ctrl+S' },
  { id: 'file_save_as', label: 'Save As', category: 'File', defaultBinding: 'Ctrl+Shift+S' },
  { id: 'edit_undo', label: 'Undo', category: 'Edit', defaultBinding: 'Ctrl+Z' },
  { id: 'edit_redo', label: 'Redo', category: 'Edit', defaultBinding: 'Ctrl+Y' },
  { id: 'edit_find', label: 'Find', category: 'Edit', defaultBinding: 'Ctrl+F' },
  { id: 'edit_find_next', label: 'Find Next', category: 'Edit', defaultBinding: 'F3' },
  { id: 'edit_find_prev', label: 'Find Previous', category: 'Edit', defaultBinding: 'Shift+F3' },
  { id: 'edit_replace', label: 'Replace', category: 'Edit', defaultBinding: 'Ctrl+H' },
  { id: 'edit_comment', label: 'Toggle Comment', category: 'Edit', defaultBinding: 'Ctrl+/' },
  { id: 'edit_overwrite', label: 'Overwrite Mode (INS/OVR)', category: 'Edit', defaultBinding: 'Insert' },
  { id: 'canvas_toggle', label: 'Show / Hide Canvas', category: 'Canvas', defaultBinding: 'Ctrl+Shift+C' },
  { id: 'canvas_fullscreen', label: 'Full Screen Canvas', category: 'Canvas', defaultBinding: 'Ctrl+Shift+F' },
  { id: 'run_start', label: 'Run / Resume', category: 'Run', defaultBinding: 'F5' },
  { id: 'run_pause', label: 'Pause / Resume', category: 'Run', defaultBinding: 'F6' },
  { id: 'run_abort', label: 'Abort', category: 'Run', defaultBinding: 'F7' },
  { id: 'tools_editor', label: 'Show / Hide Editor', category: 'Tools', defaultBinding: 'Ctrl+E' },
  { id: 'tools_inspector', label: 'Show / Hide Inspector', category: 'Tools', defaultBinding: 'Ctrl+I' },
  { id: 'tools_console', label: 'Toggle Console', category: 'Tools', defaultBinding: 'Ctrl+K' },
  { id: 'tools_direction', label: 'Direction Chooser', category: 'Tools', defaultBinding: 'Ctrl+D' },
  { id: 'tools_color', label: 'Color Picker', category: 'Tools', defaultBinding: 'Ctrl+Shift+P' },
  { id: 'settings_line_numbers', label: 'Show Line Numbers', category: 'Settings', defaultBinding: 'F11' },
  { id: 'help_context', label: 'Context Help', category: 'Help', defaultBinding: 'F2' },
];

export type ShortcutMap = Record<ShortcutActionId, string>;

const STORAGE_KEY = 'kturtle_custom_shortcuts_v1';

export function getDefaultShortcuts(): ShortcutMap {
  const map = {} as ShortcutMap;
  for (const act of SHORTCUT_ACTIONS) {
    map[act.id] = act.defaultBinding;
  }
  return map;
}

export function loadShortcuts(): ShortcutMap {
  const defaults = getDefaultShortcuts();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    for (const act of SHORTCUT_ACTIONS) {
      if (typeof parsed[act.id] === 'string') {
        defaults[act.id] = parsed[act.id];
      }
    }
  } catch {
    // Ignore storage errors
  }
  return defaults;
}

export function saveShortcuts(map: ShortcutMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function formatKeyEvent(e: KeyboardEvent): string | null {
  const rawKey = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(rawKey)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let keyName = rawKey;
  if (rawKey === ' ') keyName = 'Space';
  else if (rawKey.length === 1) keyName = rawKey.toUpperCase();
  parts.push(keyName);
  return parts.join('+');
}

export function eventMatchesShortcut(e: KeyboardEvent, binding: string): boolean {
  if (!binding) return false;
  const formatted = formatKeyEvent(e);
  if (!formatted) return false;
  return formatted.toLowerCase() === binding.trim().toLowerCase();
}
