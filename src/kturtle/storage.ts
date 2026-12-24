import type { EditorFontFamily, ThemeId } from './themes';

export interface SavedProject {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
  /** Folder path relative to Scripts/, e.g. "" for root or "math/helpers". */
  folder?: string;
}

export interface RecentItem {
  name: string;
  source: 'project' | 'example';
  id?: string;
}

export interface WorkspaceSnapshot {
  filename: string;
  activeFolder?: string;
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
const FOLDERS_KEY = 'kturtle_script_folders_v1';
const WORKSPACE_KEY = 'kturtle_workspace_state_v1';

export type SaveFolderKind = 'images' | 'scripts';

export const STORAGE_IMAGES_DIR = '/sdcard/Kturtle/Kturtle';
export const STORAGE_SCRIPTS_DIR = '/sdcard/Kturtle/Scripts';

export function sanitizeSegment(raw: string): string {
  return raw.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();
}

export function normalizeRelFolder(raw?: string | null): string {
  if (!raw) return '';
  const parts = raw
    .replace(/\\/g, '/')
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== '.');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '..') {
      out.pop();
    } else {
      const clean = sanitizeSegment(part);
      if (clean) out.push(clean);
    }
  }
  return out.join('/');
}

export function stripTurtleExtension(name: string): string {
  return name.replace(/\.turtle$/i, '').trim() || 'untitled';
}

export function ensureTurtleFilename(raw: string): string {
  const cleaned = sanitizeSegment(raw) || 'untitled';
  return cleaned.toLowerCase().endsWith('.turtle') ? cleaned : `${cleaned}.turtle`;
}

export function joinRelPath(folder: string | undefined, filename: string): string {
  const f = normalizeRelFolder(folder);
  const name = sanitizeSegment(filename) || 'untitled.turtle';
  return f ? `${f}/${name}` : name;
}

export function getProjectRelPath(proj: { name: string; folder?: string }): string {
  return joinRelPath(proj.folder, ensureTurtleFilename(proj.name));
}

export function getFolderDisplayPath(relFolder?: string): string {
  const norm = normalizeRelFolder(relFolder);
  return norm ? `${STORAGE_SCRIPTS_DIR}/${norm}` : STORAGE_SCRIPTS_DIR;
}

export function getParentRelFolder(relFolder: string): string {
  const norm = normalizeRelFolder(relFolder);
  if (!norm) return '';
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

/**
 * Resolves an `import "..."` target relative to the currently running script's folder
 * inside Scripts/. Automatically appends `.turtle` when omitted and blocks escaping Scripts/.
 */
export function resolveImportRelPath(
  currentRelFile: string | null | undefined,
  rawTarget: string
): string | null {
  const trimmed = rawTarget.replace(/\\/g, '/').trim();
  if (!trimmed) return null;

  let baseParts: string[] = [];
  if (currentRelFile) {
    const cleanCur = currentRelFile.replace(/\\/g, '/').replace(/^\/+/, '');
    const curParts = cleanCur.split('/').filter(Boolean);
    curParts.pop(); // drop current filename -> folder segments
    baseParts = curParts;
  }

  const rawParts = trimmed.split('/');
  const combined = trimmed.startsWith('/') ? [] : [...baseParts];
  for (const part of rawParts) {
    const p = part.trim();
    if (!p || p === '.') continue;
    if (p === '..') {
      if (combined.length === 0) return null; // would escape Scripts/
      combined.pop();
    } else {
      const safe = sanitizeSegment(p);
      if (!safe) return null;
      combined.push(safe);
    }
  }

  if (combined.length === 0) return null;
  const last = combined[combined.length - 1];
  combined[combined.length - 1] = last.toLowerCase().endsWith('.turtle') ? last : `${last}.turtle`;
  return combined.join('/');
}

export function loadSavedFolders(): string[] {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const set = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string') {
        const norm = normalizeRelFolder(item);
        if (norm) set.add(norm);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

export function persistFolders(folders: string[]): void {
  try {
    const unique = Array.from(
      new Set(folders.map((f) => normalizeRelFolder(f)).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(unique));
  } catch {
    // Storage quota full or unavailable
  }
}

export function addFolderToList(folders: string[], relFolder: string): string[] {
  const norm = normalizeRelFolder(relFolder);
  if (!norm) return folders;
  const set = new Set(folders.map((f) => normalizeRelFolder(f)).filter(Boolean));
  // Ensure parent folders also exist in the list
  const parts = norm.split('/');
  let acc = '';
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    set.add(acc);
  }
  const next = Array.from(set).sort((a, b) => a.localeCompare(b));
  persistFolders(next);
  return next;
}

export function renameFolderInWorkspace(
  projects: SavedProject[],
  folders: string[],
  oldFolder: string,
  newFolder: string
): { projects: SavedProject[]; folders: string[] } {
  const oldNorm = normalizeRelFolder(oldFolder);
  const newNorm = normalizeRelFolder(newFolder);
  if (!oldNorm || !newNorm || oldNorm === newNorm) return { projects, folders };
  // Prevent moving a folder into its own descendant
  if (newNorm.toLowerCase().startsWith(`${oldNorm.toLowerCase()}/`)) {
    return { projects, folders };
  }

  const rewrite = (f: string): string => {
    const n = normalizeRelFolder(f);
    if (n.toLowerCase() === oldNorm.toLowerCase()) return newNorm;
    if (n.toLowerCase().startsWith(`${oldNorm.toLowerCase()}/`)) {
      return `${newNorm}${n.slice(oldNorm.length)}`;
    }
    return n;
  };

  const nextFolders = Array.from(
    new Set([...folders.map(rewrite), newNorm].filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));
  const nextProjects = projects.map((p) => ({
    ...p,
    folder: rewrite(p.folder || ''),
  }));
  persistFolders(nextFolders);
  persistProjects(nextProjects);
  return { projects: nextProjects, folders: nextFolders };
}

export function deleteFolderInWorkspace(
  projects: SavedProject[],
  folders: string[],
  targetFolder: string
): { projects: SavedProject[]; folders: string[]; deletedProjects: SavedProject[] } {
  const targetNorm = normalizeRelFolder(targetFolder);
  if (!targetNorm) return { projects, folders, deletedProjects: [] };
  const targetLower = targetNorm.toLowerCase();
  const isInside = (f: string) => {
    const n = normalizeRelFolder(f).toLowerCase();
    return n === targetLower || n.startsWith(`${targetLower}/`);
  };
  const nextFolders = folders.filter((f) => !isInside(f));
  const deletedProjects = projects.filter((p) => isInside(p.folder || ''));
  const nextProjects = projects.filter((p) => !isInside(p.folder || ''));
  persistFolders(nextFolders);
  persistProjects(nextProjects);
  return { projects: nextProjects, folders: nextFolders, deletedProjects };
}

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
      .map((item) => ({
        ...item,
        folder: normalizeRelFolder(item.folder),
      }))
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
  existingId?: string | null,
  folder?: string
): { projects: SavedProject[]; saved: SavedProject } {
  const cleanName = stripTurtleExtension(name.trim() || 'untitled');
  const normFolder = normalizeRelFolder(folder);
  const now = Date.now();
  const target = existingId
    ? projects.find((p) => p.id === existingId)
    : projects.find(
        (p) =>
          p.name.toLowerCase() === cleanName.toLowerCase() &&
          normalizeRelFolder(p.folder) === normFolder
      );

  if (target) {
    const finalFolder = folder !== undefined ? normFolder : normalizeRelFolder(target.folder);
    const updated: SavedProject = {
      ...target,
      name: cleanName,
      code,
      folder: finalFolder,
      updatedAt: now,
    };
    const next = [updated, ...projects.filter((p) => p.id !== target.id)];
    persistProjects(next);
    return { projects: next, saved: updated };
  }

  const created: SavedProject = {
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    code,
    folder: normFolder,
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
  const clean = stripTurtleExtension(newName.trim());
  if (!clean) return projects;
  const next = projects.map((p) =>
    p.id === id ? { ...p, name: clean, updatedAt: Date.now() } : p
  );
  persistProjects(next);
  return next;
}

export function moveProjectToFolder(
  projects: SavedProject[],
  id: string,
  targetFolder: string
): { projects: SavedProject[]; moved: SavedProject | null; oldFolder: string } {
  const normTarget = normalizeRelFolder(targetFolder);
  const existing = projects.find((p) => p.id === id);
  if (!existing) return { projects, moved: null, oldFolder: '' };
  const oldFolder = normalizeRelFolder(existing.folder);
  const moved: SavedProject = { ...existing, folder: normTarget, updatedAt: Date.now() };
  const next = projects.map((p) => (p.id === id ? moved : p));
  persistProjects(next);
  return { projects: next, moved, oldFolder };
}

export interface DiskScriptEntry {
  name: string;
  filename: string;
  folder: string;
  relPath: string;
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
    subFolder?: string;
    overwrite?: boolean;
  }) => Promise<{ ok?: boolean; path?: string; needsPermission?: boolean; error?: string }>;
  listScripts?: () => Promise<{
    ok?: boolean;
    scripts?: Array<Partial<DiskScriptEntry>>;
    folders?: string[];
    hasAccess?: boolean;
  }>;
  deleteScript?: (options: { filename: string; subFolder?: string }) => Promise<{ ok?: boolean }>;
  renameScript?: (options: {
    oldFilename: string;
    newFilename: string;
    oldSubFolder?: string;
    newSubFolder?: string;
    code: string;
  }) => Promise<{ ok?: boolean }>;
  createFolder?: (options: { subFolder: string }) => Promise<{ ok?: boolean }>;
  renameFolder?: (options: { oldSubFolder: string; newSubFolder: string }) => Promise<{ ok?: boolean }>;
  deleteFolder?: (options: { subFolder: string }) => Promise<{ ok?: boolean }>;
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

export async function listNativeScripts(): Promise<{ scripts: DiskScriptEntry[]; folders: string[] }> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.listScripts !== 'function') return { scripts: [], folders: [] };
  try {
    const res = await bridge.listScripts();
    if (!res?.ok) return { scripts: [], folders: [] };
    const scripts: DiskScriptEntry[] = Array.isArray(res.scripts)
      ? res.scripts
          .filter(
            (s): s is Partial<DiskScriptEntry> & { name: string; code: string } =>
              Boolean(s) &&
              typeof s.name === 'string' &&
              typeof s.code === 'string' &&
              s.name.trim().length > 0
          )
          .map((s) => {
            const folder = normalizeRelFolder(s.folder);
            const filename = ensureTurtleFilename(s.filename || s.name);
            return {
              name: stripTurtleExtension(s.name),
              filename,
              folder,
              relPath: joinRelPath(folder, filename),
              code: s.code,
              updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
              path: typeof s.path === 'string' ? s.path : `${getFolderDisplayPath(folder)}/${filename}`,
            };
          })
      : [];
    const folders = Array.isArray(res.folders)
      ? Array.from(new Set(res.folders.map((f) => normalizeRelFolder(f)).filter(Boolean)))
      : [];
    return { scripts, folders };
  } catch {
    return { scripts: [], folders: [] };
  }
}

export async function deleteNativeScript(name: string, folder?: string): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.deleteScript !== 'function') return false;
  try {
    const res = await bridge.deleteScript({
      filename: ensureTurtleFilename(name),
      subFolder: normalizeRelFolder(folder),
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function renameNativeScript(
  oldName: string,
  newName: string,
  code: string,
  oldFolder?: string,
  newFolder?: string
): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.renameScript !== 'function') return false;
  try {
    const res = await bridge.renameScript({
      oldFilename: ensureTurtleFilename(oldName),
      newFilename: ensureTurtleFilename(newName),
      oldSubFolder: normalizeRelFolder(oldFolder),
      newSubFolder: normalizeRelFolder(newFolder !== undefined ? newFolder : oldFolder),
      code,
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function createNativeFolder(relFolder: string): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.createFolder !== 'function') return false;
  try {
    const res = await bridge.createFolder({ subFolder: normalizeRelFolder(relFolder) });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function renameNativeFolder(oldFolder: string, newFolder: string): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.renameFolder !== 'function') return false;
  try {
    const res = await bridge.renameFolder({
      oldSubFolder: normalizeRelFolder(oldFolder),
      newSubFolder: normalizeRelFolder(newFolder),
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function deleteNativeFolder(relFolder: string): Promise<boolean> {
  const bridge = getNativeFilesBridge();
  if (!bridge || typeof bridge.deleteFolder !== 'function') return false;
  try {
    const res = await bridge.deleteFolder({ subFolder: normalizeRelFolder(relFolder) });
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
  const byRel = new Map<string, SavedProject>();
  for (const p of projects) {
    byRel.set(getProjectRelPath(p).toLowerCase(), p);
  }

  let changed = false;
  for (const d of diskScripts) {
    const cleanName = stripTurtleExtension(d.name);
    if (!cleanName) continue;
    const normFolder = normalizeRelFolder(d.folder);
    const key = joinRelPath(normFolder, ensureTurtleFilename(cleanName)).toLowerCase();
    const existing = byRel.get(key);
    const ts = typeof d.updatedAt === 'number' && Number.isFinite(d.updatedAt) ? d.updatedAt : Date.now();
    if (!existing) {
      const slug = key.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'script';
      byRel.set(key, {
        id: `disk_${slug}_${Math.abs(ts % 100000)}`,
        name: cleanName,
        code: d.code,
        folder: normFolder,
        updatedAt: ts,
      });
      changed = true;
    } else if (ts > existing.updatedAt + 1000 && d.code !== existing.code) {
      byRel.set(key, {
        ...existing,
        folder: normFolder,
        code: d.code,
        updatedAt: ts,
      });
      changed = true;
    }
  }

  if (!changed) return { projects, changed: false };
  const merged = Array.from(byRel.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  persistProjects(merged);
  return { projects: merged, changed: true };
}

export function sanitizeExportFilename(raw: string, ext: string): string {
  const cleaned = sanitizeSegment(raw) || 'untitled';
  const normalizedExt = ext.startsWith('.') ? ext : `.${ext}`;
  return cleaned.toLowerCase().endsWith(normalizedExt.toLowerCase())
    ? cleaned
    : `${cleaned}${normalizedExt}`;
}

export function buildTimestampedImageName(projectName: string, now = new Date()): string {
  const base =
    sanitizeSegment(projectName.replace(/\.(turtle|png|svg|jpe?g|webp|txt)$/i, '')) || 'untitled';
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

function defaultFolderDisplay(folder: SaveFolderKind, safeName: string, subFolder?: string): string {
  const base = folder === 'images' ? STORAGE_IMAGES_DIR : STORAGE_SCRIPTS_DIR;
  const sub = normalizeRelFolder(subFolder);
  return sub ? `${base}/${sub}/${safeName}` : `${base}/${safeName}`;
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
  overwrite = false,
  subFolder?: string
): Promise<DownloadResult> {
  const safeName = sanitizeExportFilename(rawFilename, ext);
  const targetFolder = resolveFolder(mimeType, folder);
  const normSub = normalizeRelFolder(subFolder);
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });

  const nativeFiles = getNativeFilesBridge();
  if (nativeFiles) {
    try {
      const base64 = await blobToBase64(blob);
      const res = await nativeFiles.saveFile({
        filename: safeName,
        mimeType,
        base64,
        folder: targetFolder,
        subFolder: normSub,
        overwrite,
      });
      if (res?.ok) {
        return {
          ok: true,
          filename: safeName,
          location: res.path || defaultFolderDisplay(targetFolder, safeName, normSub),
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

export function exportTurtleFile(
  name: string,
  code: string,
  subFolder?: string
): Promise<DownloadResult> {
  return downloadAppFile(
    name,
    '.turtle',
    code,
    'text/plain;charset=utf-8',
    'scripts',
    true,
    subFolder
  );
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
