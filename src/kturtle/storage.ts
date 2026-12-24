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

export type SaveFolderKind = 'images' | 'scripts';

export const STORAGE_IMAGES_DIR = '/sdcard/Kturtle/Kturtle';
export const STORAGE_SCRIPTS_DIR = '/sdcard/Kturtle/Scripts';

export interface DiskScriptEntry {
  name: string;
  filename: string;
  code: string;
  updatedAt: number;
  path: string;
}

interface NativeFilesBridge {
  saveFile: (options: {
    filename: string;
    mimeType: string;
    base64: string;
    folder?: SaveFolderKind;
    overwrite?: boolean;
  }) => Promise<{ ok?: boolean; path?: string; needsPermission?: boolean; error?: string }>;
  listScripts?: () => Promise<{ ok?: boolean; scripts?: DiskScriptEntry[]; hasAccess?: boolean }>;
  deleteScript?: (options: { filename: string }) => Promise<{ ok?: boolean }>;
  renameScript?: (options: {
    oldFilename: string;
    newFilename: string;
    code: string;
  }) => Promise<{ ok?: boolean }>;
  copyImageToClipboard?: (options: {
    base64: string;
    mimeType: string;
  }) => Promise<{ ok?: boolean; error?: string }>;
  getStorageStatus?: () => Promise<{ hasAccess?: boolean; imagesDir?: string; scriptsDir?: string }>;
  requestStorageAccess?: () => Promise<{ hasAccess?: boolean; openedSettings?: boolean }>;
}

function getNativeFilesBridge(): NativeFilesBridge | null {
  try {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: { KturtleFiles?: NativeFilesBridge };
        };
      }
    ).Capacitor;
    if (cap?.isNativePlatform?.() && typeof cap.Plugins?.KturtleFiles?.saveFile === 'function') {
      return cap.Plugins.KturtleFiles;
    }
  } catch {
    // Ignore bridge detection errors
  }
  return null;
}

export function isNativeFilesAvailable(): boolean {
  return getNativeFilesBridge() !== null;
}

export async function checkNativeStorageAccess(): Promise<boolean | null> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.getStorageStatus !== 'function') return null;
  try {
    const res = await bridge.getStorageStatus();
    return Boolean(res?.hasAccess);
  } catch {
    return null;
  }
}

export async function requestNativeStorageAccess(): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.requestStorageAccess !== 'function') return false;
  try {
    const res = await bridge.requestStorageAccess();
    return Boolean(res?.hasAccess);
  } catch {
    return false;
  }
}

export async function listNativeScripts(): Promise<DiskScriptEntry[]> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.listScripts !== 'function') return [];
  try {
    const res = await bridge.listScripts();
    if (!res?.ok || !Array.isArray(res.scripts)) return [];
    return res.scripts.filter(
      (s): s is DiskScriptEntry =>
        Boolean(s) &&
        typeof s.name === 'string' &&
        typeof s.code === 'string' &&
        s.name.trim().length > 0
    );
  } catch {
    return [];
  }
}

export async function deleteNativeScript(name: string): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.deleteScript !== 'function') return false;
  try {
    const res = await bridge.deleteScript({
      filename: sanitizeExportFilename(name, '.turtle'),
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function renameNativeScript(
  oldName: string,
  newName: string,
  code: string
): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.renameScript !== 'function') return false;
  try {
    const res = await bridge.renameScript({
      oldFilename: sanitizeExportFilename(oldName, '.turtle'),
      newFilename: sanitizeExportFilename(newName, '.turtle'),
      code,
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export function mergeDiskScriptsIntoProjects(
  projects: SavedProject[],
  diskScripts: DiskScriptEntry[]
): { projects: SavedProject[]; changed: boolean } {
  if (diskScripts.length === 0) return { projects, changed: false };
  const byName = new Map<string, SavedProject>();
  for (const p of projects) {
    byName.set(p.name.toLowerCase(), p);
  }

  let changed = false;
  for (const d of diskScripts) {
    const cleanName = d.name.trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    const existing = byName.get(key);
    const ts = typeof d.updatedAt === 'number' && Number.isFinite(d.updatedAt) ? d.updatedAt : Date.now();
    if (!existing) {
      const slug = key.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'script';
      byName.set(key, {
        id: `disk_${slug}_${Math.abs(ts % 100000)}`,
        name: cleanName,
        code: d.code,
        updatedAt: ts,
      });
      changed = true;
    } else if (ts > existing.updatedAt + 1000 && d.code !== existing.code) {
      byName.set(key, {
        ...existing,
        code: d.code,
        updatedAt: ts,
      });
      changed = true;
    }
  }

  if (!changed) return { projects, changed: false };
  const merged = Array.from(byName.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  persistProjects(merged);
  return { projects: merged, changed: true };
}

export function sanitizeExportFilename(raw: string, ext: string): string {
  const cleaned = raw.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'untitled';
  const normalizedExt = ext.startsWith('.') ? ext : `.${ext}`;
  return cleaned.toLowerCase().endsWith(normalizedExt.toLowerCase())
    ? cleaned
    : `${cleaned}${normalizedExt}`;
}

export function buildTimestampedImageName(projectName: string, now = new Date()): string {
  const base = projectName
    .replace(/\.(turtle|png|svg|jpe?g|webp|txt)$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .trim() || 'untitled';
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${base}_${stamp}`;
}

function resolveFolder(mimeType: string, folder?: SaveFolderKind): SaveFolderKind {
  if (folder) return folder;
  return mimeType.toLowerCase().startsWith('image/') ? 'images' : 'scripts';
}

function defaultFolderDisplay(folder: SaveFolderKind, safeName: string): string {
  const dir = folder === 'images' ? STORAGE_IMAGES_DIR : STORAGE_SCRIPTS_DIR;
  return `${dir}/${safeName}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx !== -1 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode file'));
    reader.readAsDataURL(blob);
  });
}

export interface DownloadResult {
  ok: boolean;
  filename: string;
  location?: string;
  needsPermission?: boolean;
}

function triggerWebBlobDownload(blob: Blob, safeName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function downloadAppFile(
  rawFilename: string,
  ext: string,
  content: string | Blob,
  mimeType: string,
  folder?: SaveFolderKind,
  overwrite = false
): Promise<DownloadResult> {
  const safeName = sanitizeExportFilename(rawFilename, ext);
  const targetFolder = resolveFolder(mimeType, folder);
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType });

  const nativeFiles = getNativeFilesBridge();
  if (nativeFiles) {
    try {
      const base64 = await blobToBase64(blob);
      const res = await nativeFiles.saveFile({
        filename: safeName,
        mimeType,
        base64,
        folder: targetFolder,
        overwrite,
      });
      if (res?.ok) {
        return {
          ok: true,
          filename: safeName,
          location: res.path || defaultFolderDisplay(targetFolder, safeName),
          needsPermission: Boolean(res.needsPermission),
        };
      }
      return { ok: false, filename: safeName };
    } catch {
      return { ok: false, filename: safeName };
    }
  }

  try {
    triggerWebBlobDownload(blob, safeName);
    return { ok: true, filename: safeName };
  } catch {
    return { ok: false, filename: safeName };
  }
}

export async function downloadDataUrl(
  rawFilename: string,
  ext: string,
  dataUrl: string,
  mimeType: string,
  folder?: SaveFolderKind,
  overwrite = false
): Promise<DownloadResult> {
  const safeName = sanitizeExportFilename(rawFilename, ext);
  const targetFolder = resolveFolder(mimeType, folder);
  const nativeFiles = getNativeFilesBridge();
  if (nativeFiles) {
    try {
      const idx = dataUrl.indexOf(',');
      const base64 = idx !== -1 ? dataUrl.slice(idx + 1) : dataUrl;
      const res = await nativeFiles.saveFile({
        filename: safeName,
        mimeType,
        base64,
        folder: targetFolder,
        overwrite,
      });
      if (res?.ok) {
        return {
          ok: true,
          filename: safeName,
          location: res.path || defaultFolderDisplay(targetFolder, safeName),
          needsPermission: Boolean(res.needsPermission),
        };
      }
      return { ok: false, filename: safeName };
    } catch {
      return { ok: false, filename: safeName };
    }
  }

  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = safeName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 500);
    return { ok: true, filename: safeName };
  } catch {
    return { ok: false, filename: safeName };
  }
}

export function exportTurtleFile(name: string, code: string): Promise<DownloadResult> {
  return downloadAppFile(name, '.turtle', code, 'text/plain;charset=utf-8', 'scripts', true);
}

export async function copyCanvasImageToClipboard(
  canvas: HTMLCanvasElement
): Promise<{ ok: boolean; reason?: string }> {
  const nativeFiles = getNativeFilesBridge();
  if (nativeFiles && typeof nativeFiles.copyImageToClipboard === 'function') {
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const idx = dataUrl.indexOf(',');
      const base64 = idx !== -1 ? dataUrl.slice(idx + 1) : dataUrl;
      const res = await nativeFiles.copyImageToClipboard({
        base64,
        mimeType: 'image/png',
      });
      return res?.ok ? { ok: true } : { ok: false, reason: res?.error };
    } catch {
      return { ok: false };
    }
  }

  try {
    if (
      typeof ClipboardItem === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== 'function'
    ) {
      return { ok: false, reason: 'Clipboard image copy is not supported in this browser' };
    }
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/png');
    });
    if (!blob) return { ok: false, reason: 'Could not capture canvas image' };
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'Clipboard permission denied' };
  }
}
