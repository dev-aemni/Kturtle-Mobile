import type { EditorFontFamily, ThemeId } from './themes';

export interface SavedProject {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
}

export interface RecentItem {
  name: string;
  source: 'project' | 'example';
  id?: string;
}

export interface WorkspaceSnapshot {
  filename: string;
  activeProjectId: string | null;
  code: string;
  dirty: boolean;
  canvasMode: 'hidden' | 'half' | 'full';
  canvasSharePct: number;
  showEditor: boolean;
  showInspector: boolean;
  showConsoleBar: boolean;
  inspectorTab: 'variables' | 'functions' | 'tree';
  showLineNumbers: boolean;
  syntaxHighlight: boolean;
  speed: 'full' | 'full-no-highlight' | 'slow' | 'slower' | 'slowest' | 'step';
  consoleHistory: string[];
  hadCanvasDrawing: boolean;
  spriteIcon: string;
  colorScheme: ThemeId | 'light' | 'dark';
  showErrors: boolean;
  overwriteMode: boolean;
  recentItems: RecentItem[];
  editorFontSize: number;
  editorLineSpacing: number;
  editorTabSize: 2 | 4;
  editorFontFamily: EditorFontFamily;
}

const STORAGE_KEY = 'kturtle_saved_projects_v1';
const WORKSPACE_KEY = 'kturtle_workspace_state_v1';

export function loadSavedProjects(): SavedProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedProject =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.code === 'string' &&
          typeof item.updatedAt === 'number'
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function persistProjects(projects: SavedProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Storage quota full or unavailable
  }
}

export function loadWorkspaceSnapshot(): Partial<WorkspaceSnapshot> | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as Partial<WorkspaceSnapshot>;
  } catch {
    return null;
  }
}

export function saveWorkspaceSnapshot(snapshot: WorkspaceSnapshot): void {
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(snapshot));
  } catch {
    // Storage quota full or unavailable
  }
}

export function upsertProject(
  projects: SavedProject[],
  name: string,
  code: string,
  existingId?: string | null
): { projects: SavedProject[]; saved: SavedProject } {
  const cleanName = name.trim() || 'untitled';
  const now = Date.now();
  const target = existingId
    ? projects.find((p) => p.id === existingId)
    : projects.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());

  if (target) {
    const updated: SavedProject = { ...target, name: cleanName, code, updatedAt: now };
    const next = [updated, ...projects.filter((p) => p.id !== target.id)];
    persistProjects(next);
    return { projects: next, saved: updated };
  }

  const created: SavedProject = {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    code,
    updatedAt: now,
  };
  const next = [created, ...projects];
  persistProjects(next);
  return { projects: next, saved: created };
}

export function deleteProject(projects: SavedProject[], id: string): SavedProject[] {
  const next = projects.filter((p) => p.id !== id);
  persistProjects(next);
  return next;
}

export function renameProject(
  projects: SavedProject[],
  id: string,
  newName: string
): SavedProject[] {
  const clean = newName.trim();
  if (!clean) return projects;
  const next = projects.map((p) =>
    p.id === id ? { ...p, name: clean, updatedAt: Date.now() } : p
  );
  persistProjects(next);
  return next;
}

export function exportTurtleFile(name: string, code: string): void {
  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name.endsWith('.turtle') ? name : `${name}.turtle`;
  a.click();
  URL.revokeObjectURL(url);
}
