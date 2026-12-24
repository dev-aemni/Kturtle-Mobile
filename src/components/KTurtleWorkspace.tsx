import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText,
  FilePlus,
  Folder,
  FolderOpen,
  Check,
  Save,
  Play,
  Pause,
  CircleSlash,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Terminal,
  X,
  Eye,
  EyeOff,
  Code2,
  Undo2,
  Redo2,
  MessageSquare,
} from 'lucide-react';
import {
  AstNode,
  createInitialTurtleState,
  DrawCommand,
  ExecutionSpeed,
  FunctionEntry,
  highlightLineTokens,
  parseTurtleScript,
  TurtleInterpreter,
  TurtleState,
  VariableEntry,
} from '../kturtle/engine';
import { TURTLE_EXAMPLES } from '../kturtle/examples';
import {
  addFolderToList,
  buildTimestampedImageName,
  copyCanvasImageToClipboard,
  createNativeFolder,
  deleteFolderInWorkspace,
  deleteNativeFolder,
  deleteNativeScript,
  deleteProject,
  downloadAppFile,
  downloadDataUrl,
  ensureTurtleFilename,
  exportTurtleFile,
  getParentRelFolder,
  getProjectRelPath,
  joinRelPath,
  listNativeScripts,
  loadSavedFolders,
  loadSavedProjects,
  loadWorkspaceSnapshot,
  mergeDiskScriptsIntoProjects,
  moveProjectToFolder,
  normalizeRelFolder,
  persistFolders,
  RecentItem,
  renameFolderInWorkspace,
  renameNativeFolder,
  renameNativeScript,
  renameProject,
  resolveImportRelPath,
  SavedProject,
  saveWorkspaceSnapshot,
  stripTurtleExtension,
  upsertProject,
} from '../kturtle/storage';
import {
  eventMatchesShortcut,
  getDefaultShortcuts,
  loadShortcuts,
  saveShortcuts,
  ShortcutActionId,
  ShortcutMap,
} from '../kturtle/shortcuts';
import {
  APP_FONT_DEFAULT,
  APP_FONT_MAX,
  APP_FONT_MIN,
  APP_FONT_PRESETS,
  clampAppFontSize,
  EditorFontFamily,
  fontScalePercent,
  getTheme,
  normalizeThemeId,
  ThemeId,
  THEMES,
} from '../kturtle/themes';
import {
  AssistantAction,
  AssistantMessage,
  clearChatHistory,
  loadChatHistory,
  parseAssistantReply,
  saveChatHistory,
  sendAssistantMessage,
} from '../kturtle/assistant';
import { KTurtleAssistantDrawer } from './KTurtleAssistantDrawer';
import { KTurtleEditor } from './KTurtleEditor';
import { CanvasViewMode, PannableCanvas } from './PannableCanvas';
import { ScriptsDrawer } from './ScriptsDrawer';
import {
  ColorPickerDialog,
  ConfigureShortcutsDialog,
  DirectionChooserDialog,
  EditorSettingsDialog,
  HelpReferenceDialog,
  OfflineHandbookDialog,
  SaveAsDialog,
  SavedProjectsDialog,
} from './KTurtleDialogs';

interface KTurtleWorkspaceProps {
  editorTextareaRef: React.RefObject<HTMLTextAreaElement | null>;
  consoleInputRef: React.RefObject<HTMLInputElement | null>;
  askInputRef: React.RefObject<HTMLInputElement | null>;
}

interface MenuItemDef {
  label?: string;
  shortcut?: string;
  href?: string;
  disabled?: boolean;
  sep?: boolean;
  action?: () => void;
  submenu?: MenuItemDef[];
}

const SPRITE_OPTIONS = [
  { id: '/assets/kturtle/turtle.svg', label: 'Kturtle' },
  { id: '/assets/kturtle/turtle_grey.svg', label: 'Kturtle (Gray)' },
  { id: '/assets/kturtle/nearly_a_turtle.svg', label: 'Nearly a Turtle' },
  { id: '/assets/kturtle/crab.svg', label: 'Crab' },
  { id: '/assets/kturtle/ant.svg', label: 'Ant' },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHighlightedHtml(title: string, code: string): string {
  const tokenHex: Record<string, string> = {
    keyword: '#111111;font-weight:700',
    command: '#00008b',
    number: '#8b0000',
    boolean: '#8b0000',
    string: '#c40000',
    variable: '#8b008b;font-weight:700',
    comment: '#787d82;font-style:italic',
    operator: '#4050e8;font-weight:700',
    punctuation: '#006400;font-weight:700',
  };
  const body = code
    .split('\n')
    .map((line) =>
      highlightLineTokens(line)
        .map((t) => {
          const style = tokenHex[t.type];
          return style
            ? `<span style="color:${style}">${escapeHtml(t.value)}</span>`
            : escapeHtml(t.value);
        })
        .join('')
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)} — Kturtle Script</title>
<style>
  body { font-family: "IBM Plex Mono", ui-monospace, monospace; background: #fcfcfc; color: #232629; margin: 24px; }
  h1 { font-family: system-ui, sans-serif; font-size: 16px; margin-bottom: 12px; }
  pre { background: #ffffff; border: 1px solid #d4d6d8; padding: 14px; border-radius: 4px; font-size: 13px; line-height: 1.5; white-space: pre-wrap; }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<pre>${body}</pre>
</body>
</html>`;
}

function printHtmlViaIframe(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 1200);
  };
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // Print blocked or unsupported in sandboxed frame
    }
    cleanup();
  }, 150);
}

const SPEED_OPTIONS: { id: ExecutionSpeed; label: string }[] = [
  { id: 'full', label: 'Full Speed' },
  { id: 'full-no-highlight', label: 'Full Speed (no highlighting)' },
  { id: 'slow', label: 'Slow' },
  { id: 'slower', label: 'Slower' },
  { id: 'slowest', label: 'Slowest' },
  { id: 'step', label: 'Step-by-Step' },
];

function getBackingDpr(): number {
  return Math.max(2, Math.min(4, window.devicePixelRatio || 2));
}

function buildSvgFromCommands(
  cmds: DrawCommand[],
  width: number,
  height: number,
  bg: [number, number, number]
): string {
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="rgb(${bg[0]},${bg[1]},${bg[2]})"/>`,
  ];

  for (const cmd of cmds) {
    if (cmd.type === 'line') {
      parts.push(
        `<line x1="${cmd.x1.toFixed(2)}" y1="${cmd.y1.toFixed(2)}" x2="${cmd.x2.toFixed(2)}" y2="${cmd.y2.toFixed(2)}" stroke="rgb(${cmd.color[0]},${cmd.color[1]},${cmd.color[2]})" stroke-width="${cmd.width}" stroke-linecap="round"/>`
      );
    } else if (cmd.type === 'text') {
      const escaped = cmd.text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      parts.push(
        `<text x="${cmd.x.toFixed(2)}" y="${cmd.y.toFixed(2)}" transform="rotate(${cmd.direction} ${cmd.x.toFixed(2)} ${cmd.y.toFixed(2)})" fill="rgb(${cmd.color[0]},${cmd.color[1]},${cmd.color[2]})" font-family="sans-serif" font-size="${cmd.fontSize}" dominant-baseline="hanging">${escaped}</text>`
      );
    } else if (cmd.type === 'shape') {
      const stroke = `rgb(${cmd.color[0]},${cmd.color[1]},${cmd.color[2]})`;
      const xf = `translate(${cmd.x.toFixed(2)} ${cmd.y.toFixed(2)}) rotate(${cmd.direction})`;
      if (cmd.shape === 'rectangle') {
        parts.push(
          `<rect x="0" y="0" width="${cmd.args[0] || 0}" height="${cmd.args[1] || 0}" transform="${xf}" fill="none" stroke="${stroke}" stroke-width="${cmd.width}"/>`
        );
      } else if (cmd.shape === 'ellipse') {
        parts.push(
          `<ellipse cx="0" cy="0" rx="${Math.abs(cmd.args[0] || 0) / 2}" ry="${Math.abs(cmd.args[1] || 0) / 2}" transform="${xf}" fill="none" stroke="${stroke}" stroke-width="${cmd.width}"/>`
        );
      } else if (cmd.shape === 'polygon') {
        const sides = Math.max(3, Math.min(36, Math.round(cmd.args[0] || 3)));
        const r = Math.abs(cmd.args[1] || 40);
        const spoke = Math.max(0.05, Math.min(1, cmd.args[2] ?? 1));
        const pts: string[] = [];
        if (spoke < 0.999) {
          for (let i = 0; i < sides * 2; i++) {
            const rad = (i * Math.PI) / sides - Math.PI / 2;
            const curR = i % 2 === 0 ? r : r * spoke;
            pts.push(`${(Math.cos(rad) * curR).toFixed(2)},${(Math.sin(rad) * curR).toFixed(2)}`);
          }
        } else {
          for (let i = 0; i < sides; i++) {
            const rad = (i * 2 * Math.PI) / sides - Math.PI / 2;
            pts.push(`${(Math.cos(rad) * r).toFixed(2)},${(Math.sin(rad) * r).toFixed(2)}`);
          }
        }
        parts.push(
          `<polygon points="${pts.join(' ')}" transform="${xf}" fill="none" stroke="${stroke}" stroke-width="${cmd.width}" stroke-linejoin="round"/>`
        );
      } else if (cmd.shape === 'triangle') {
        const a = Math.max(1, cmd.args[0] || 50);
        const b = Math.max(1, cmd.args[1] || 50);
        const c = Math.max(1, cmd.args[2] || 50);
        const cosAngle = Math.max(-1, Math.min(1, (a * a + c * c - b * b) / (2 * a * c)));
        const x2 = c * cosAngle;
        const y2 = -c * Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));
        parts.push(
          `<polygon points="0,0 ${a.toFixed(2)},0 ${x2.toFixed(2)},${y2.toFixed(2)}" transform="${xf}" fill="none" stroke="${stroke}" stroke-width="${cmd.width}" stroke-linejoin="round"/>`
        );
      }
    }
  }

  parts.push('</svg>');
  return parts.join('\n');
}

const AstTreeItem: React.FC<{ node: AstNode; depth?: number; darkMode?: boolean }> = ({
  node,
  depth = 0,
  darkMode = false,
}) => {
  const [expanded, setExpanded] = useState(depth < 2);
  const hasChildren = Boolean(node.children && node.children.length > 0);

  return (
    <div>
      <button
        type="button"
        onClick={() => hasChildren && setExpanded((e) => !e)}
        className={`w-full flex items-center gap-1 text-left py-0.5 pr-2 text-[11px] leading-tight ${
          darkMode ? 'text-[#eff0f1] hover:bg-[#1c3d57]' : 'text-[#232629] hover:bg-[#e3f2fd]'
        }`}
        style={{ paddingLeft: `${depth * 10 + 4}px` }}
      >
        <span className="w-3 h-3 flex items-center justify-center shrink-0 text-[#7f8c8d]">
          {hasChildren ? (
            expanded ? (
              <ChevronDown className="w-2.5 h-2.5" />
            ) : (
              <ChevronRight className="w-2.5 h-2.5" />
            )
          ) : null}
        </span>
        <span className="font-medium truncate">{node.label}</span>
        <span className="ml-auto text-[10px] text-[#7f8c8d] shrink-0">:{node.line}</span>
      </button>
      {hasChildren && expanded && (
        <div>
          {node.children!.map((child, idx) => (
            <AstTreeItem
              key={`${child.line}-${child.column}-${idx}`}
              node={child}
              depth={depth + 1}
              darkMode={darkMode}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const KTurtleWorkspace: React.FC<KTurtleWorkspaceProps> = ({
  editorTextareaRef,
  consoleInputRef,
  askInputRef,
}) => {
  const initialSnapRef = useRef(loadWorkspaceSnapshot());
  const snap = initialSnapRef.current;

  const [filename, setFilename] = useState(snap?.filename || 'flower');
  const [activeFolder, setActiveFolder] = useState(() => normalizeRelFolder(snap?.activeFolder));
  const [folders, setFolders] = useState<string[]>(() => loadSavedFolders());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    snap?.activeProjectId ?? null
  );
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() => loadSavedProjects());
  const [code, setCode] = useState(
    typeof snap?.code === 'string' ? snap.code : TURTLE_EXAMPLES[0].code
  );
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [dirty, setDirty] = useState(Boolean(snap?.dirty));
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [canvasMode, setCanvasMode] = useState<CanvasViewMode>(
    snap?.canvasMode === 'half' || snap?.canvasMode === 'full' ? snap.canvasMode : 'hidden'
  );
  const [canvasSharePct, setCanvasSharePct] = useState(
    typeof snap?.canvasSharePct === 'number'
      ? Math.max(25, Math.min(78, snap.canvasSharePct))
      : 52
  );
  const [showEditor, setShowEditor] = useState(
    typeof snap?.showEditor === 'boolean' ? snap.showEditor : true
  );
  const [showInspector, setShowInspector] = useState(Boolean(snap?.showInspector));
  const [showConsoleBar, setShowConsoleBar] = useState(Boolean(snap?.showConsoleBar));
  const [findOpen, setFindOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [findNavCommand, setFindNavCommand] = useState<{ dir: 'next' | 'prev'; seq: number } | null>(
    null
  );
  const [inspectorTab, setInspectorTab] = useState<'variables' | 'functions' | 'tree'>(
    snap?.inspectorTab === 'functions' || snap?.inspectorTab === 'tree'
      ? snap.inspectorTab
      : 'variables'
  );

  const [showLineNumbers, setShowLineNumbers] = useState(
    typeof snap?.showLineNumbers === 'boolean' ? snap.showLineNumbers : true
  );
  const [syntaxHighlight, setSyntaxHighlight] = useState(
    typeof snap?.syntaxHighlight === 'boolean' ? snap.syntaxHighlight : true
  );
  const [showErrors, setShowErrors] = useState(
    typeof snap?.showErrors === 'boolean' ? snap.showErrors : true
  );
  const [overwriteMode, setOverwriteMode] = useState(Boolean(snap?.overwriteMode));
  const [colorScheme, setColorScheme] = useState<ThemeId>(() =>
    normalizeThemeId(snap?.colorScheme)
  );
  const theme = getTheme(colorScheme);
  const darkMode = theme.isDark;
  const [editorFontSize, setEditorFontSize] = useState<number>(
    typeof snap?.editorFontSize === 'number'
      ? clampAppFontSize(snap.editorFontSize)
      : APP_FONT_DEFAULT
  );
  const [editorLineSpacing, setEditorLineSpacing] = useState<number>(
    snap?.editorLineSpacing === 1.35 || snap?.editorLineSpacing === 1.7
      ? snap.editorLineSpacing
      : 1.5
  );
  const [editorTabSize, setEditorTabSize] = useState<2 | 4>(
    snap?.editorTabSize === 4 ? 4 : 2
  );
  const [editorFontFamily, setEditorFontFamily] = useState<EditorFontFamily>(
    snap?.editorFontFamily === 'system-mono' || snap?.editorFontFamily === 'sans'
      ? snap.editorFontFamily
      : 'ibm-plex'
  );
  const [spriteIcon, setSpriteIcon] = useState(
    typeof snap?.spriteIcon === 'string' && snap.spriteIcon
      ? snap.spriteIcon
      : '/assets/kturtle/turtle.svg'
  );
  const [recentItems, setRecentItems] = useState<RecentItem[]>(
    Array.isArray(snap?.recentItems) ? snap.recentItems : []
  );
  const [shortcuts, setShortcuts] = useState<ShortcutMap>(() => loadShortcuts());

  const [cursorPos, setCursorPos] = useState({ line: 1, column: 1 });
  const [cursorWord, setCursorWord] = useState('');
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [errorState, setErrorState] = useState<{
    msg: string;
    line: number;
    file?: string | null;
  } | null>(null);

  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<ExecutionSpeed>(snap?.speed || 'slow');
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [speedMenuAnchor, setSpeedMenuAnchor] = useState<{ left: number; top: number } | null>(
    null
  );

  const [consoleText, setConsoleText] = useState('');
  const [consoleHistory, setConsoleHistory] = useState<string[]>(
    Array.isArray(snap?.consoleHistory) ? snap.consoleHistory : []
  );
  const [consoleHistoryOpen, setConsoleHistoryOpen] = useState(false);

  const [turtleState, setTurtleState] = useState<TurtleState>(createInitialTurtleState);
  const [variables, setVariables] = useState<VariableEntry[]>([]);
  const [functions, setFunctions] = useState<FunctionEntry[]>([]);
  const [astTree, setAstTree] = useState<AstNode | null>(null);

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [activeSubmenuLabel, setActiveSubmenuLabel] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<{ left: number; top: number } | null>(null);
  const [hadCanvasDrawing, setHadCanvasDrawing] = useState(Boolean(snap?.hadCanvasDrawing));
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [scriptsDrawerOpen, setScriptsDrawerOpen] = useState(false);
  const [tabNewFileOpen, setTabNewFileOpen] = useState(false);
  const [tabNewFileName, setTabNewFileName] = useState('');
  const [draftDirtyIds, setDraftDirtyIds] = useState<Record<string, boolean>>({});
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [directionOpen, setDirectionOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpTerm, setHelpTerm] = useState<string | null>(null);
  const [handbookOpen, setHandbookOpen] = useState(false);
  const [handbookPage, setHandbookPage] = useState('index.html');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [editorSettingsOpen, setEditorSettingsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>(() =>
    loadChatHistory()
  );
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [unsavedPrompt, setUnsavedPrompt] = useState<{ run: () => void } | null>(null);
  const afterSaveActionRef = useRef<(() => void) | null>(null);
  const [messageDialog, setMessageDialog] = useState<{ text: string; resolve: () => void } | null>(
    null
  );
  const [askDialog, setAskDialog] = useState<{ prompt: string; resolve: (val: string) => void } | null>(
    null
  );
  const [askValue, setAskValue] = useState('');

  const dockAreaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const spriteInputRef = useRef<HTMLInputElement>(null);
  const speedRef = useRef<ExecutionSpeed>(speed);
  const abortRef = useRef(false);
  const pausedRef = useRef(false);
  const stepResumeRef = useRef<(() => void) | null>(null);
  const interpreterRef = useRef<TurtleInterpreter | null>(null);
  const initializedRef = useRef(false);
  const canvasSizeRef = useRef({ width: 400, height: 400 });
  const canvasBgRef = useRef<[number, number, number]>([255, 255, 255]);
  const drawLogRef = useRef<DrawCommand[]>([]);
  const splitDragRef = useRef<{ startY: number; startPct: number } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const savedProjectsRef = useRef<SavedProject[]>(savedProjects);
  const activeFolderRef = useRef<string>(activeFolder);
  const filenameRef = useRef<string>(filename);
  const edgeSwipeRef = useRef<{ x: number; y: number } | null>(null);
  const draftsRef = useRef<
    Record<string, { code: string; undoStack: string[]; redoStack: string[]; dirty: boolean }>
  >({});
  const activeTabElRef = useRef<HTMLButtonElement | null>(null);
  const tabNewFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    savedProjectsRef.current = savedProjects;
  }, [savedProjects]);

  useEffect(() => {
    activeFolderRef.current = activeFolder;
  }, [activeFolder]);

  useEffect(() => {
    filenameRef.current = filename;
  }, [filename]);

  const flashNotice = useCallback((text: string) => {
    setStatusNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setStatusNotice(null), 1800);
  }, []);

  useEffect(() => {
    saveChatHistory(assistantMessages);
  }, [assistantMessages]);

  const pushRecentItem = useCallback((item: RecentItem) => {
    setRecentItems((prev) => {
      const filtered = prev.filter(
        (r) => !(r.source === item.source && r.name === item.name && r.id === item.id)
      );
      return [item, ...filtered].slice(0, 8);
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const scale = clampAppFontSize(editorFontSize) / APP_FONT_DEFAULT;
    document.documentElement.style.setProperty('--ui-scale', String(scale));
  }, [editorFontSize]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    const parsed = parseTurtleScript(code, getProjectRelPath({ name: filename, folder: activeFolder }));
    setAstTree(parsed.ast);
  }, [activeFolder, code, filename]);

  // Auto-persist exact workspace state so nothing is ever lost after restart
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveWorkspaceSnapshot({
        filename,
        activeFolder,
        activeProjectId,
        code,
        dirty,
        canvasMode,
        canvasSharePct,
        showEditor,
        showInspector,
        showConsoleBar,
        inspectorTab,
        showLineNumbers,
        syntaxHighlight,
        speed,
        consoleHistory,
        hadCanvasDrawing,
        spriteIcon,
        colorScheme,
        showErrors,
        overwriteMode,
        recentItems,
        editorFontSize,
        editorLineSpacing,
        editorTabSize,
        editorFontFamily,
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [
    activeFolder,
    activeProjectId,
    canvasMode,
    canvasSharePct,
    code,
    colorScheme,
    consoleHistory,
    dirty,
    editorFontFamily,
    editorFontSize,
    editorLineSpacing,
    editorTabSize,
    filename,
    hadCanvasDrawing,
    inspectorTab,
    overwriteMode,
    recentItems,
    showConsoleBar,
    showEditor,
    showErrors,
    showInspector,
    showLineNumbers,
    speed,
    spriteIcon,
    syntaxHighlight,
  ]);

  const markDraftDirty = useCallback((projectId: string | null, isDirty: boolean) => {
    if (!projectId) return;
    setDraftDirtyIds((prev) => {
      if (Boolean(prev[projectId]) === isDirty) return prev;
      if (!isDirty) {
        const next = { ...prev };
        delete next[projectId];
        return next;
      }
      return { ...prev, [projectId]: true };
    });
  }, []);

  const clearDraft = useCallback((projectId: string | null | undefined) => {
    if (!projectId) return;
    delete draftsRef.current[projectId];
    setDraftDirtyIds((prev) => {
      if (!(projectId in prev)) return prev;
      const next = { ...prev };
      delete next[projectId];
      return next;
    });
  }, []);

  const stashCurrentDraft = useCallback(() => {
    if (!activeProjectId) return;
    if (dirty || draftsRef.current[activeProjectId]) {
      draftsRef.current[activeProjectId] = { code, undoStack, redoStack, dirty };
      markDraftDirty(activeProjectId, dirty);
    }
  }, [activeProjectId, code, dirty, markDraftDirty, redoStack, undoStack]);

  useEffect(() => {
    activeTabElRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeProjectId, activeFolder]);

  useEffect(() => {
    if (tabNewFileOpen) {
      requestAnimationFrame(() => tabNewFileInputRef.current?.focus());
    }
  }, [tabNewFileOpen]);

  const updateCode = useCallback(
    (nextCode: string, recordUndo = true) => {
      if (nextCode === code) return;
      if (recordUndo) {
        setUndoStack((prev) => [...prev.slice(-19), code]);
        setRedoStack([]);
      }
      setCode(nextCode);
      setDirty(true);
      markDraftDirty(activeProjectId, true);
    },
    [activeProjectId, code, markDraftDirty]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r.slice(-19), code]);
    setCode(prev);
    setDirty(true);
    markDraftDirty(activeProjectId, true);
  }, [activeProjectId, code, markDraftDirty, undoStack]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s.slice(-19), code]);
    setCode(next);
    setDirty(true);
    markDraftDirty(activeProjectId, true);
  }, [activeProjectId, code, markDraftDirty, redoStack]);

  const insertAtCursor = useCallback(
    (snippet: string) => {
      const ta = editorTextareaRef.current;
      setShowEditor(true);
      if (canvasMode === 'full') setCanvasMode('half');
      if (!ta) {
        updateCode(`${code}\n${snippet}`);
        return;
      }
      const start = ta.selectionStart ?? code.length;
      const end = ta.selectionEnd ?? code.length;
      const next = code.slice(0, start) + snippet + code.slice(end);
      updateCode(next);
      requestAnimationFrame(() => {
        ta.focus();
        ta.selectionStart = ta.selectionEnd = start + snippet.length;
      });
    },
    [canvasMode, code, editorTextareaRef, updateCode]
  );

  const toggleCommentLines = useCallback(() => {
    const ta = editorTextareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    const lineStart = code.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = code.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? code.length : lineEndIdx;
    const block = code.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const allCommented = lines.every((l) => l.trim().length === 0 || l.trimStart().startsWith('#'));
    const nextBlock = lines
      .map((l) => {
        if (l.trim().length === 0) return l;
        return allCommented ? l.replace(/^(\s*)#\s?/, '$1') : `# ${l}`;
      })
      .join('\n');
    updateCode(code.slice(0, lineStart) + nextBlock + code.slice(lineEnd));
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(lineStart, lineStart + nextBlock.length);
    });
  }, [code, editorTextareaRef, updateCode]);

  const applyDrawCommand = useCallback((cmd: DrawCommand) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = getBackingDpr();

    if (cmd.type === 'canvasSize') {
      canvasSizeRef.current = { width: cmd.width, height: cmd.height };
      canvas.width = Math.round(cmd.width * dpr);
      canvas.height = Math.round(cmd.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const [r, g, b] = canvasBgRef.current;
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, 0, cmd.width, cmd.height);
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (cmd.type === 'canvasColor') {
      canvasBgRef.current = [cmd.r, cmd.g, cmd.b];
      ctx.fillStyle = `rgb(${cmd.r}, ${cmd.g}, ${cmd.b})`;
      ctx.fillRect(0, 0, canvasSizeRef.current.width, canvasSizeRef.current.height);
      return;
    }

    if (cmd.type === 'clear') {
      drawLogRef.current = [];
      ctx.clearRect(0, 0, canvasSizeRef.current.width, canvasSizeRef.current.height);
      const [r, g, b] = canvasBgRef.current;
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(0, 0, canvasSizeRef.current.width, canvasSizeRef.current.height);
      return;
    }

    drawLogRef.current.push(cmd);

    if (cmd.type === 'line') {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cmd.x1, cmd.y1);
      ctx.lineTo(cmd.x2, cmd.y2);
      ctx.strokeStyle = `rgb(${cmd.color[0]}, ${cmd.color[1]}, ${cmd.color[2]})`;
      ctx.lineWidth = cmd.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (cmd.type === 'text') {
      ctx.save();
      ctx.translate(cmd.x, cmd.y);
      ctx.rotate((cmd.direction * Math.PI) / 180);
      ctx.fillStyle = `rgb(${cmd.color[0]}, ${cmd.color[1]}, ${cmd.color[2]})`;
      ctx.font = `${cmd.fontSize}px "Noto Sans", sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(cmd.text, 0, 0);
      ctx.restore();
      return;
    }

    if (cmd.type === 'shape') {
      ctx.save();
      ctx.translate(cmd.x, cmd.y);
      ctx.rotate((cmd.direction * Math.PI) / 180);
      ctx.strokeStyle = `rgb(${cmd.color[0]}, ${cmd.color[1]}, ${cmd.color[2]})`;
      ctx.lineWidth = cmd.width;
      ctx.lineJoin = 'round';
      ctx.beginPath();

      if (cmd.shape === 'rectangle') {
        const w = cmd.args[0] || 0;
        const h = cmd.args[1] || 0;
        ctx.rect(0, 0, w, h);
      } else if (cmd.shape === 'ellipse') {
        const rx = Math.abs(cmd.args[0] || 0) / 2;
        const ry = Math.abs(cmd.args[1] || 0) / 2;
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      } else if (cmd.shape === 'polygon') {
        const sides = Math.max(3, Math.min(36, Math.round(cmd.args[0] || 3)));
        const r = Math.abs(cmd.args[1] || 40);
        const spoke = Math.max(0.05, Math.min(1, cmd.args[2] ?? 1));
        if (spoke < 0.999) {
          for (let i = 0; i <= sides * 2; i++) {
            const angle = (i * Math.PI) / sides - Math.PI / 2;
            const curR = i % 2 === 0 ? r : r * spoke;
            const px = Math.cos(angle) * curR;
            const py = Math.sin(angle) * curR;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        } else {
          for (let i = 0; i <= sides; i++) {
            const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
            const px = Math.cos(angle) * r;
            const py = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        }
      } else if (cmd.shape === 'triangle') {
        const a = Math.max(1, cmd.args[0] || 50);
        const b = Math.max(1, cmd.args[1] || 50);
        const c = Math.max(1, cmd.args[2] || 50);
        const cosAngle = Math.max(-1, Math.min(1, (a * a + c * c - b * b) / (2 * a * c)));
        const x2 = c * cosAngle;
        const y2 = -c * Math.sqrt(Math.max(0, 1 - cosAngle * cosAngle));
        ctx.moveTo(0, 0);
        ctx.lineTo(a, 0);
        ctx.lineTo(x2, y2);
        ctx.closePath();
      }
      ctx.stroke();
      ctx.restore();
    }
  }, []);

  const waitIfPaused = useCallback(async (_line: number) => {
    if (speedRef.current === 'step') {
      setPaused(true);
      pausedRef.current = true;
    }
    while (pausedRef.current && !abortRef.current) {
      await new Promise<void>((resolve) => {
        stepResumeRef.current = resolve;
      });
    }
  }, []);

  const getInterpreter = useCallback(() => {
    if (!interpreterRef.current) {
      interpreterRef.current = new TurtleInterpreter({
        onStateChange: (s) => setTurtleState(s),
        onDraw: applyDrawCommand,
        onInspectorUpdate: (vars, funcs) => {
          setVariables(vars);
          setFunctions(funcs);
        },
        onLineChange: (line) => setActiveLine(line),
        onError: (msg, line, file) => setErrorState({ msg, line, file: file ?? null }),
        onMessage: (text) =>
          new Promise<void>((resolve) => {
            setMessageDialog({ text, resolve });
          }),
        onAsk: (prompt) =>
          new Promise<string>((resolve) => {
            setAskValue('');
            setAskDialog({ prompt, resolve });
          }),
        getSpeed: () => speedRef.current,
        shouldAbort: () => abortRef.current,
        waitIfPaused,
        resolveImport: async (target, fromFile) => {
          const currentRel =
            fromFile ||
            joinRelPath(activeFolderRef.current, ensureTurtleFilename(filenameRef.current));
          const targetRel = resolveImportRelPath(currentRel, target);
          if (!targetRel) {
            return { ok: false, error: `Invalid import path "${target}"` };
          }
          const lowerTarget = targetRel.toLowerCase();
          const inMemory = savedProjectsRef.current.find(
            (p) => getProjectRelPath(p).toLowerCase() === lowerTarget
          );
          if (inMemory) {
            const draft = draftsRef.current[inMemory.id];
            return {
              ok: true,
              code: draft ? draft.code : inMemory.code,
              filename: ensureTurtleFilename(inMemory.name),
              path: targetRel,
            };
          }
          // Fall back to reading directly from /sdcard/Kturtle/Scripts on native Android
          const disk = await listNativeScripts();
          if (disk.scripts.length > 0 || disk.folders.length > 0) {
            if (disk.scripts.length > 0) {
              const { projects: merged, changed } = mergeDiskScriptsIntoProjects(
                savedProjectsRef.current,
                disk.scripts
              );
              if (changed) {
                savedProjectsRef.current = merged;
                setSavedProjects(merged);
              }
            }
            const onDisk = disk.scripts.find((s) => s.relPath.toLowerCase() === lowerTarget);
            if (onDisk) {
              return {
                ok: true,
                code: onDisk.code,
                filename: onDisk.filename,
                path: targetRel,
              };
            }
          }
          return {
            ok: false,
            error: `Cannot import "${targetRel}": file not found`,
          };
        },
      });
    }
    return interpreterRef.current;
  }, [applyDrawCommand, waitIfPaused]);

  const handleRun = useCallback(
    async (scriptOverride?: string, keepWorld = false, runSpeed?: ExecutionSpeed) => {
      if (running && pausedRef.current && !scriptOverride) {
        pausedRef.current = false;
        setPaused(false);
        const resume = stepResumeRef.current;
        stepResumeRef.current = null;
        resume?.();
        return;
      }
      if (running) return;

      setCanvasMode((prev) => {
        if (prev === 'hidden') return showEditor ? 'half' : 'full';
        return prev;
      });

      const prevSpeed = speedRef.current;
      if (runSpeed) speedRef.current = runSpeed;

      setErrorState(null);
      abortRef.current = false;
      pausedRef.current = false;
      setPaused(false);
      setRunning(true);
      setOpenMenu(null);
      setSpeedMenuOpen(false);

      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const interp = getInterpreter();
      const sourceFile = scriptOverride
        ? null
        : getProjectRelPath({ name: filename, folder: activeFolder });
      await interp.run(scriptOverride ?? code, keepWorld, sourceFile);

      if (runSpeed) speedRef.current = prevSpeed;
      setHadCanvasDrawing(drawLogRef.current.length > 0);
      setRunning(false);
      setPaused(false);
      setActiveLine(null);
    },
    [activeFolder, code, filename, getInterpreter, running, showEditor]
  );

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const interp = getInterpreter();
    interp.resetWorld();
    const s = initialSnapRef.current;
    if (s?.hadCanvasDrawing && typeof s.code === 'string' && s.code.trim()) {
      const prevSpeed = speedRef.current;
      speedRef.current = 'full-no-highlight';
      const sourceFile = getProjectRelPath({
        name: s.filename || 'flower',
        folder: normalizeRelFolder(s.activeFolder),
      });
      void interp.run(s.code, false, sourceFile).finally(() => {
        speedRef.current = prevSpeed;
      });
    }
  }, [getInterpreter]);

  const handlePause = useCallback(() => {
    if (!running) return;
    if (pausedRef.current) {
      pausedRef.current = false;
      setPaused(false);
      const resume = stepResumeRef.current;
      stepResumeRef.current = null;
      resume?.();
    } else {
      pausedRef.current = true;
      setPaused(true);
    }
  }, [running]);

  const handleAbort = useCallback(() => {
    abortRef.current = true;
    pausedRef.current = false;
    setPaused(false);
    const resume = stepResumeRef.current;
    stepResumeRef.current = null;
    resume?.();
  }, []);

  const handleExecuteConsole = async () => {
    const trimmed = consoleText.trim();
    if (!trimmed) return;
    setConsoleHistory((prev) => [trimmed, ...prev.filter((h) => h !== trimmed)].slice(0, 20));
    setConsoleText('');
    setConsoleHistoryOpen(false);
    const lower = trimmed.toLowerCase();
    if (lower === 'reset' || lower === 'clear') {
      if (running) {
        abortRef.current = true;
        pausedRef.current = false;
        setPaused(false);
        const resume = stepResumeRef.current;
        stepResumeRef.current = null;
        resume?.();
        await new Promise<void>((resolve) => setTimeout(resolve, 20));
      }
      if (lower === 'reset') {
        getInterpreter().resetWorld();
        setHadCanvasDrawing(false);
        setErrorState(null);
        flashNotice('Canvas reset (editor code unchanged)');
        return;
      }
    }
    await handleRun(trimmed, true, 'full-no-highlight');
    if (lower === 'clear') {
      setHadCanvasDrawing(false);
      flashNotice('Canvas cleared (editor code unchanged)');
    }
  };

  const guardUnsaved = useCallback(
    (action: () => void) => {
      if (dirty && code.trim().length > 0) {
        setOpenMenu(null);
        setActiveSubmenuLabel(null);
        setUnsavedPrompt({ run: action });
      } else {
        action();
      }
    },
    [code, dirty]
  );

  const performNew = useCallback(() => {
    handleAbort();
    setFilename('untitled');
    setActiveProjectId(null);
    setCode('reset\n');
    setUndoStack([]);
    setRedoStack([]);
    setDirty(false);
    setErrorState(null);
    setShowEditor(true);
    setHadCanvasDrawing(false);
    if (canvasMode === 'full') setCanvasMode('half');
    getInterpreter().resetWorld();
    setOpenMenu(null);
  }, [canvasMode, getInterpreter, handleAbort]);

  const handleNew = useCallback(() => {
    guardUnsaved(performNew);
  }, [guardUnsaved, performNew]);

  // Save project (localStorage + automatic .turtle file in /sdcard/Kturtle/Scripts)
  const handleSaveInternal = useCallback(() => {
    const { projects, saved } = upsertProject(
      savedProjectsRef.current,
      filename,
      code,
      activeProjectId,
      activeFolder
    );
    savedProjectsRef.current = projects;
    setSavedProjects(projects);
    setActiveProjectId(saved.id);
    setFilename(saved.name);
    setActiveFolder(normalizeRelFolder(saved.folder));
    setDirty(false);
    clearDraft(saved.id);
    pushRecentItem({ name: saved.name, source: 'project', id: saved.id });
    setOpenMenu(null);
    setActiveSubmenuLabel(null);
    void exportTurtleFile(saved.name, code, saved.folder).then((res) => {
      flashNotice(
        res.ok
          ? res.location
            ? res.needsPermission
              ? `Saved ${res.location} (Allow access in Saved Projects for /sdcard/Kturtle/Scripts)`
              : `Saved ${res.location}`
            : `Saved ${res.filename}`
          : `Saved "${saved.name}"`
      );
    });
  }, [activeFolder, activeProjectId, clearDraft, code, filename, flashNotice, pushRecentItem]);

  const handleSaveAsSubmit = (newName: string) => {
    const { projects, saved } = upsertProject(
      savedProjectsRef.current,
      newName,
      code,
      null,
      activeFolder
    );
    savedProjectsRef.current = projects;
    setSavedProjects(projects);
    setActiveProjectId(saved.id);
    setFilename(saved.name);
    setActiveFolder(normalizeRelFolder(saved.folder));
    setDirty(false);
    clearDraft(saved.id);
    pushRecentItem({ name: saved.name, source: 'project', id: saved.id });
    setSaveAsOpen(false);
    void exportTurtleFile(saved.name, code, saved.folder).then((res) => {
      flashNotice(
        res.ok
          ? res.location
            ? res.needsPermission
              ? `Saved ${res.location} (Allow access in Saved Projects for /sdcard/Kturtle/Scripts)`
              : `Saved ${res.location}`
            : `Saved ${res.filename}`
          : `Saved "${saved.name}"`
      );
    });
    const pending = afterSaveActionRef.current;
    afterSaveActionRef.current = null;
    if (pending) pending();
  };

  const performOpenSavedProject = (proj: SavedProject) => {
    const targetFolder = normalizeRelFolder(proj.folder);
    const sameFolder = targetFolder === normalizeRelFolder(activeFolder);
    const draft = draftsRef.current[proj.id];
    handleAbort();
    setActiveProjectId(proj.id);
    setFilename(proj.name);
    setActiveFolder(targetFolder);
    setCode(draft ? draft.code : proj.code);
    setUndoStack(draft ? draft.undoStack : []);
    setRedoStack(draft ? draft.redoStack : []);
    setDirty(draft ? draft.dirty : false);
    setErrorState(null);
    setProjectsOpen(false);
    setShowEditor(true);
    pushRecentItem({ name: proj.name, source: 'project', id: proj.id });
    if (canvasMode === 'full') setCanvasMode('half');
    if (!sameFolder) {
      setHadCanvasDrawing(false);
      getInterpreter().resetWorld();
    }
  };

  const handleOpenSavedProject = (proj: SavedProject) => {
    if (proj.id === activeProjectId) {
      setProjectsOpen(false);
      setScriptsDrawerOpen(false);
      return;
    }
    if (!activeProjectId && dirty && code.trim().length > 0) {
      guardUnsaved(() => performOpenSavedProject(proj));
      return;
    }
    stashCurrentDraft();
    performOpenSavedProject(proj);
  };

  const performCreateFileInFolder = (rawName: string, folder: string) => {
    const cleanName = stripTurtleExtension(rawName);
    const normFolder = normalizeRelFolder(folder);
    const existing = savedProjectsRef.current.find(
      (p) =>
        p.name.toLowerCase() === cleanName.toLowerCase() &&
        normalizeRelFolder(p.folder) === normFolder
    );
    if (existing) {
      performOpenSavedProject(existing);
      setScriptsDrawerOpen(false);
      flashNotice(`Opened existing ${ensureTurtleFilename(existing.name)}`);
      return;
    }
    const starter = `# ${ensureTurtleFilename(cleanName)}\n`;
    const { projects, saved } = upsertProject(
      savedProjectsRef.current,
      cleanName,
      starter,
      null,
      normFolder
    );
    savedProjectsRef.current = projects;
    setSavedProjects(projects);
    setActiveProjectId(saved.id);
    setFilename(saved.name);
    setActiveFolder(normFolder);
    setCode(starter);
    setUndoStack([]);
    setRedoStack([]);
    setDirty(false);
    setErrorState(null);
    setShowEditor(true);
    setScriptsDrawerOpen(false);
    if (canvasMode === 'full') setCanvasMode('half');
    pushRecentItem({ name: saved.name, source: 'project', id: saved.id });
    void exportTurtleFile(saved.name, starter, normFolder);
    flashNotice(`Created ${getProjectRelPath(saved)}`);
  };

  const handleCreateFileInFolder = (rawName: string, folder: string) => {
    if (!activeProjectId && dirty && code.trim().length > 0) {
      guardUnsaved(() => performCreateFileInFolder(rawName, folder));
      return;
    }
    stashCurrentDraft();
    performCreateFileInFolder(rawName, folder);
  };

  const handleCreateFolderInWorkspace = (relFolder: string) => {
    const norm = normalizeRelFolder(relFolder);
    if (!norm) return;
    setFolders((prev) => addFolderToList(prev, norm));
    setActiveFolder(norm);
    void createNativeFolder(norm);
    flashNotice(`Opened new folder /${norm}`);
  };

  const handleRenameFileById = (id: string, newName: string) => {
    const target = savedProjects.find((p) => p.id === id);
    const clean = stripTurtleExtension(newName.trim());
    if (!target || !clean) return;
    const next = renameProject(savedProjects, id, clean);
    setSavedProjects(next);
    if (activeProjectId === id) setFilename(clean);
    if (target.name !== clean) {
      void renameNativeScript(target.name, clean, target.code, target.folder, target.folder);
    }
  };

  const handleDeleteFileById = (id: string) => {
    const target = savedProjects.find((p) => p.id === id);
    const next = deleteProject(savedProjects, id);
    setSavedProjects(next);
    clearDraft(id);
    if (activeProjectId === id) setActiveProjectId(null);
    if (target) void deleteNativeScript(target.name, target.folder);
  };

  const handleMoveFileById = (id: string, targetFolder: string) => {
    const { projects, moved, oldFolder } = moveProjectToFolder(savedProjects, id, targetFolder);
    if (!moved) return;
    setSavedProjects(projects);
    const normTarget = normalizeRelFolder(moved.folder);
    if (activeProjectId === id) setActiveFolder(normTarget);
    if (oldFolder !== normTarget) {
      void renameNativeScript(moved.name, moved.name, moved.code, oldFolder, normTarget);
      flashNotice(`Moved to ${getProjectRelPath(moved)}`);
    }
  };

  const handleRenameFolderInWorkspace = (oldFolder: string, newFolder: string) => {
    const oldNorm = normalizeRelFolder(oldFolder);
    const newNorm = normalizeRelFolder(newFolder);
    if (!oldNorm || !newNorm || oldNorm === newNorm) return;
    const { projects: nextProj, folders: nextFolders } = renameFolderInWorkspace(
      savedProjects,
      folders,
      oldNorm,
      newNorm
    );
    setSavedProjects(nextProj);
    setFolders(nextFolders);
    setActiveFolder((cur) => {
      const n = normalizeRelFolder(cur);
      if (n.toLowerCase() === oldNorm.toLowerCase()) return newNorm;
      if (n.toLowerCase().startsWith(`${oldNorm.toLowerCase()}/`)) {
        return `${newNorm}${n.slice(oldNorm.length)}`;
      }
      return n;
    });
    void renameNativeFolder(oldNorm, newNorm);
    flashNotice(`Renamed folder to /${newNorm}`);
  };

  const handleDeleteFolderInWorkspace = (targetFolder: string) => {
    const targetNorm = normalizeRelFolder(targetFolder);
    if (!targetNorm) return;
    const {
      projects: nextProj,
      folders: nextFolders,
      deletedProjects,
    } = deleteFolderInWorkspace(savedProjects, folders, targetNorm);
    setSavedProjects(nextProj);
    setFolders(nextFolders);
    for (const dp of deletedProjects) {
      clearDraft(dp.id);
    }
    if (activeProjectId && deletedProjects.some((p) => p.id === activeProjectId)) {
      setActiveProjectId(null);
    }
    setActiveFolder((cur) => {
      const n = normalizeRelFolder(cur).toLowerCase();
      const t = targetNorm.toLowerCase();
      if (n === t || n.startsWith(`${t}/`)) {
        return getParentRelFolder(targetNorm);
      }
      return cur;
    });
    void deleteNativeFolder(targetNorm);
    flashNotice(`Deleted folder /${targetNorm}`);
  };

  const handleExportHtml = () => {
    const html = buildHighlightedHtml(filename || 'untitled', code);
    setOpenMenu(null);
    void downloadAppFile(
      filename || 'kturtle',
      '.html',
      html,
      'text/html;charset=utf-8',
      'scripts',
      true
    ).then((res) => {
      flashNotice(
        res.ok
          ? res.location
            ? `Saved ${res.location}`
            : `Downloaded ${res.filename}`
          : `Could not export ${res.filename}`
      );
    });
  };

  const handlePrintScript = () => {
    const html = buildHighlightedHtml(filename || 'untitled', code);
    printHtmlViaIframe(html);
    flashNotice('Preparing script print...');
  };

  const handlePrintCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const html = `<!doctype html><html><head><title>${escapeHtml(
      filename || 'Kturtle Canvas'
    )}</title><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;}img{max-width:100%;max-height:100vh;border:1px solid #333;}</style></head><body><img src="${dataUrl}" /></body></html>`;
    printHtmlViaIframe(html);
    flashNotice('Preparing canvas print...');
  };

  const handleExportCanvasPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const imageName = buildTimestampedImageName(filename || 'untitled');
    setOpenMenu(null);
    void downloadDataUrl(imageName, '.png', url, 'image/png', 'images', false).then(
      (res) => {
        flashNotice(
          res.ok
            ? res.location
              ? `Saved ${res.location}`
              : `Downloaded ${res.filename}`
            : `Could not export ${res.filename}`
        );
      }
    );
  };

  const syncDiskScripts = useCallback(() => {
    void listNativeScripts().then(({ scripts: diskScripts, folders: diskFolders }) => {
      if (diskScripts.length > 0) {
        setSavedProjects((prev) => {
          const { projects, changed } = mergeDiskScriptsIntoProjects(prev, diskScripts);
          return changed ? projects : prev;
        });
      }
      if (diskFolders.length > 0) {
        setFolders((prev) => {
          const mergedSet = new Set([...prev, ...diskFolders].map((f) => normalizeRelFolder(f)).filter(Boolean));
          if (mergedSet.size === prev.length) return prev;
          const next = Array.from(mergedSet).sort((a, b) => a.localeCompare(b));
          persistFolders(next);
          return next;
        });
      }
    });
  }, []);

  useEffect(() => {
    syncDiskScripts();
    window.addEventListener('focus', syncDiskScripts);
    document.addEventListener('visibilitychange', syncDiskScripts);
    return () => {
      window.removeEventListener('focus', syncDiskScripts);
      document.removeEventListener('visibilitychange', syncDiskScripts);
    };
  }, [syncDiskScripts]);

  const handleCopyCanvasImage = () => {
    const canvas = canvasRef.current;
    setOpenMenu(null);
    if (!canvas) return;
    void copyCanvasImageToClipboard(canvas).then((res) => {
      flashNotice(
        res.ok
          ? 'Copied output image to clipboard'
          : res.reason || 'Could not copy image to clipboard'
      );
    });
  };

  const handleExportCanvasSvg = () => {
    const svg = buildSvgFromCommands(
      drawLogRef.current,
      canvasSizeRef.current.width,
      canvasSizeRef.current.height,
      canvasBgRef.current
    );
    const imageName = buildTimestampedImageName(filename || 'untitled');
    setOpenMenu(null);
    void downloadAppFile(
      imageName,
      '.svg',
      svg,
      'image/svg+xml;charset=utf-8',
      'images',
      false
    ).then((res) => {
      flashNotice(
        res.ok
          ? res.location
            ? `Saved ${res.location}`
            : `Downloaded ${res.filename}`
          : `Could not export ${res.filename}`
      );
    });
  };

  const handleOpenFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const cleanName = file.name.replace(/\.(turtle|txt)$/i, '');
      setFilename(cleanName);
      setActiveProjectId(null);
      setCode(content);
      setUndoStack([]);
      setRedoStack([]);
      setDirty(true);
      setErrorState(null);
      setShowEditor(true);
      if (canvasMode === 'full') setCanvasMode('half');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCustomSpriteUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.startsWith('data:image/')) {
        setSpriteIcon(dataUrl);
        flashNotice('Custom turtle icon applied');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleClipboardAction = async (kind: 'cut' | 'copy' | 'paste') => {
    setShowEditor(true);
    if (canvasMode === 'full') setCanvasMode('half');
    const ta = editorTextareaRef.current;
    if (!ta) return;
    ta.focus();
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    const selected = code.slice(start, end);

    try {
      if (kind === 'copy') {
        await navigator.clipboard.writeText(selected || code);
        flashNotice('Copied to clipboard');
      } else if (kind === 'cut') {
        if (!selected) return;
        await navigator.clipboard.writeText(selected);
        updateCode(code.slice(0, start) + code.slice(end));
        requestAnimationFrame(() => ta.setSelectionRange(start, start));
      } else {
        const text = await navigator.clipboard.readText();
        if (!text) return;
        updateCode(code.slice(0, start) + text + code.slice(end));
        requestAnimationFrame(() =>
          ta.setSelectionRange(start + text.length, start + text.length)
        );
      }
    } catch {
      flashNotice(`Use device ${kind} menu if clipboard is blocked`);
    }
  };

  const performLoadExample = (name: string, exampleCode: string) => {
    handleAbort();
    setFilename(name);
    setActiveProjectId(null);
    setCode(exampleCode);
    setUndoStack([]);
    setRedoStack([]);
    setDirty(false);
    setErrorState(null);
    setOpenMenu(null);
    setActiveSubmenuLabel(null);
    setShowEditor(true);
    setHadCanvasDrawing(false);
    pushRecentItem({ name, source: 'example' });
    if (canvasMode === 'full') setCanvasMode('half');
    getInterpreter().resetWorld();
  };

  const loadExample = (name: string, exampleCode: string) => {
    guardUnsaved(() => performLoadExample(name, exampleCode));
  };

  const handleShortcutChange = useCallback((actionId: ShortcutActionId, binding: string) => {
    setShortcuts((prev) => {
      const next = { ...prev, [actionId]: binding };
      saveShortcuts(next);
      return next;
    });
  }, []);

  const handleResetShortcuts = useCallback(() => {
    const defaults = getDefaultShortcuts();
    setShortcuts(defaults);
    saveShortcuts(defaults);
  }, []);

  const openContextHelp = useCallback(
    (term?: string) => {
      const clean = (term ?? cursorWord).trim();
      setHelpTerm(clean || null);
      setHelpOpen(true);
    },
    [cursorWord]
  );

  const openFindBar = useCallback(
    (withReplace = false) => {
      setShowEditor(true);
      if (canvasMode === 'full') setCanvasMode('half');
      setFindOpen(true);
      if (withReplace) setReplaceOpen(true);
    },
    [canvasMode]
  );

  const triggerFindNav = useCallback(
    (dir: 'next' | 'prev') => {
      setShowEditor(true);
      if (canvasMode === 'full') setCanvasMode('half');
      setFindOpen(true);
      setFindNavCommand({ dir, seq: Date.now() });
    },
    [canvasMode]
  );

  const toggleCanvasPreview = useCallback(() => {
    setCanvasMode((prev) => {
      if (prev === 'hidden') {
        return showEditor ? 'half' : 'full';
      }
      return 'hidden';
    });
  }, [showEditor]);

  const toggleEditorPane = useCallback(() => {
    setShowEditor((prev) => {
      const next = !prev;
      if (next && canvasMode === 'full') {
        setCanvasMode('half');
      } else if (!next && canvasMode === 'half') {
        setCanvasMode('full');
      }
      return next;
    });
  }, [canvasMode]);

  const handleCloseEditor = useCallback(() => {
    setShowEditor(false);
    setCanvasMode((prev) => (prev === 'half' ? 'full' : prev));
  }, []);

  const handleCanvasModeChange = useCallback(
    (nextMode: CanvasViewMode) => {
      if (nextMode === 'half' && !showEditor) {
        setShowEditor(true);
      }
      setCanvasMode(nextMode);
    },
    [showEditor]
  );

  // Customizable hardware keyboard shortcuts matching desktop KTurtle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Never intercept keys while the user is rebinding inside Configure Shortcuts
      if (shortcutsOpen) return;

      if (e.key === 'Escape') {
        if (unsavedPrompt) {
          setUnsavedPrompt(null);
          afterSaveActionRef.current = null;
        } else if (openMenu) {
          setOpenMenu(null);
          setActiveSubmenuLabel(null);
        } else if (speedMenuOpen) setSpeedMenuOpen(false);
        else if (findOpen || replaceOpen) {
          setFindOpen(false);
          setReplaceOpen(false);
        } else if (scriptsDrawerOpen) setScriptsDrawerOpen(false);
        else if (projectsOpen) setProjectsOpen(false);
        else if (saveAsOpen) {
          setSaveAsOpen(false);
          afterSaveActionRef.current = null;
        } else if (directionOpen) setDirectionOpen(false);
        else if (colorOpen) setColorOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else if (handbookOpen) setHandbookOpen(false);
        else if (editorSettingsOpen) setEditorSettingsOpen(false);
        else if (assistantOpen) setAssistantOpen(false);
        else if (aboutOpen) setAboutOpen(false);
        else if (canvasMode === 'full') setCanvasMode('half');
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          setEditorFontSize((s) => Math.min(APP_FONT_MAX, s + 1));
          return;
        }
        if (e.key === '-') {
          e.preventDefault();
          setEditorFontSize((s) => Math.max(APP_FONT_MIN, s - 1));
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          setEditorFontSize(APP_FONT_DEFAULT);
          return;
        }
      }

      const match = (id: ShortcutActionId) => eventMatchesShortcut(e, shortcuts[id]);

      if (match('run_start')) {
        e.preventDefault();
        void handleRun();
      } else if (match('run_pause')) {
        e.preventDefault();
        handlePause();
      } else if (match('run_abort')) {
        e.preventDefault();
        handleAbort();
      } else if (match('file_new')) {
        e.preventDefault();
        handleNew();
      } else if (match('file_open')) {
        e.preventDefault();
        setProjectsOpen(true);
      } else if (match('file_save_as')) {
        e.preventDefault();
        setSaveAsOpen(true);
      } else if (match('file_save')) {
        e.preventDefault();
        handleSaveInternal();
      } else if (match('edit_find')) {
        e.preventDefault();
        openFindBar(false);
      } else if (match('edit_find_next')) {
        e.preventDefault();
        triggerFindNav('next');
      } else if (match('edit_find_prev')) {
        e.preventDefault();
        triggerFindNav('prev');
      } else if (match('edit_replace')) {
        e.preventDefault();
        openFindBar(true);
      } else if (match('edit_comment')) {
        e.preventDefault();
        toggleCommentLines();
      } else if (match('edit_overwrite')) {
        e.preventDefault();
        setOverwriteMode((m) => !m);
      } else if (match('edit_undo')) {
        if (document.activeElement === editorTextareaRef.current) {
          e.preventDefault();
          handleUndo();
        }
      } else if (match('edit_redo')) {
        if (document.activeElement === editorTextareaRef.current) {
          e.preventDefault();
          handleRedo();
        }
      } else if (match('canvas_toggle')) {
        e.preventDefault();
        toggleCanvasPreview();
      } else if (match('canvas_fullscreen')) {
        e.preventDefault();
        handleCanvasModeChange(canvasMode === 'full' ? 'half' : 'full');
      } else if (match('tools_editor')) {
        e.preventDefault();
        toggleEditorPane();
      } else if (match('tools_inspector')) {
        e.preventDefault();
        setShowInspector((s) => !s);
      } else if (match('tools_console')) {
        e.preventDefault();
        setShowConsoleBar(true);
        setTimeout(() => consoleInputRef.current?.focus(), 30);
      } else if (match('tools_direction')) {
        e.preventDefault();
        setDirectionOpen(true);
      } else if (match('tools_color')) {
        e.preventDefault();
        setColorOpen(true);
      } else if (match('settings_line_numbers')) {
        e.preventDefault();
        setShowLineNumbers((s) => !s);
      } else if (match('help_context')) {
        e.preventDefault();
        openContextHelp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    aboutOpen,
    assistantOpen,
    canvasMode,
    colorOpen,
    consoleInputRef,
    directionOpen,
    editorSettingsOpen,
    editorTextareaRef,
    findOpen,
    handleAbort,
    handleCanvasModeChange,
    handleNew,
    handlePause,
    handleRedo,
    handleRun,
    handleSaveInternal,
    handleUndo,
    handbookOpen,
    helpOpen,
    openContextHelp,
    openFindBar,
    openMenu,
    projectsOpen,
    replaceOpen,
    saveAsOpen,
    scriptsDrawerOpen,
    shortcuts,
    shortcutsOpen,
    speedMenuOpen,
    toggleCanvasPreview,
    toggleCommentLines,
    toggleEditorPane,
    triggerFindNav,
    unsavedPrompt,
  ]);

  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    splitDragRef.current = { startY: e.clientY, startPct: canvasSharePct };
  };

  const handleSplitPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = splitDragRef.current;
    const area = dockAreaRef.current;
    if (!drag || !area) return;
    const dy = e.clientY - drag.startY;
    const totalH = Math.max(200, area.clientHeight);
    const deltaPct = (dy / totalH) * 100;
    setCanvasSharePct(Math.max(25, Math.min(78, drag.startPct - deltaPct)));
  };

  const handleSplitPointerUp = () => {
    splitDragRef.current = null;
  };

  useEffect(() => {
    if (!openMenu && !speedMenuOpen && !consoleHistoryOpen) return;
    const close = () => {
      setOpenMenu(null);
      setActiveSubmenuLabel(null);
      setSpeedMenuOpen(false);
      setConsoleHistoryOpen(false);
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenu, speedMenuOpen, consoleHistoryOpen]);

  const recentMenuItems: MenuItemDef[] =
    recentItems.length === 0
      ? [{ label: 'No recent files', disabled: true }]
      : recentItems.map((item) => ({
          label: `${item.name}${item.source === 'example' ? ' (example)' : ''}`,
          action: () => {
            if (item.source === 'project') {
              const found = savedProjects.find(
                (p) => (item.id && p.id === item.id) || p.name === item.name
              );
              if (found) handleOpenSavedProject(found);
              else flashNotice(`"${item.name}" was removed`);
            } else {
              const ex = TURTLE_EXAMPLES.find((e) => e.name === item.name);
              if (ex) loadExample(ex.name, ex.code);
            }
          },
        }));

  const menus: { id: string; items: MenuItemDef[] }[] = [
    {
      id: 'File',
      items: [
        { label: 'New', shortcut: shortcuts.file_new, action: handleNew },
        {
          label: 'Workspace Files...',
          action: () => setScriptsDrawerOpen(true),
        },
        {
          label: 'Saved Projects...',
          shortcut: shortcuts.file_open,
          action: () => setProjectsOpen(true),
        },
        {
          label: 'Open from Device...',
          action: () => guardUnsaved(() => fileInputRef.current?.click()),
        },
        { label: 'Recent Files', submenu: recentMenuItems },
        {
          label: 'Examples',
          submenu: TURTLE_EXAMPLES.map((ex) => ({
            label: ex.name,
            action: () => loadExample(ex.name, ex.code),
          })),
        },
        { sep: true },
        { label: 'Save', shortcut: shortcuts.file_save, action: handleSaveInternal },
        {
          label: 'Save As...',
          shortcut: shortcuts.file_save_as,
          action: () => setSaveAsOpen(true),
        },
        { label: 'Export to HTML...', action: handleExportHtml },
        { sep: true },
        { label: 'Print Script...', action: handlePrintScript },
      ],
    },
    {
      id: 'Edit',
      items: [
        {
          label: 'Undo',
          shortcut: shortcuts.edit_undo,
          disabled: undoStack.length === 0,
          action: handleUndo,
        },
        {
          label: 'Redo',
          shortcut: shortcuts.edit_redo,
          disabled: redoStack.length === 0,
          action: handleRedo,
        },
        { sep: true },
        { label: 'Cut', action: () => void handleClipboardAction('cut') },
        { label: 'Copy', action: () => void handleClipboardAction('copy') },
        { label: 'Paste', action: () => void handleClipboardAction('paste') },
        {
          label: 'Select All',
          shortcut: 'Ctrl+A',
          action: () => {
            setShowEditor(true);
            requestAnimationFrame(() => {
              editorTextareaRef.current?.focus();
              editorTextareaRef.current?.select();
            });
          },
        },
        { sep: true },
        { label: 'Find...', shortcut: shortcuts.edit_find, action: () => openFindBar(false) },
        {
          label: 'Find Next',
          shortcut: shortcuts.edit_find_next,
          action: () => triggerFindNav('next'),
        },
        {
          label: 'Find Previous',
          shortcut: shortcuts.edit_find_prev,
          action: () => triggerFindNav('prev'),
        },
        {
          label: 'Replace...',
          shortcut: shortcuts.edit_replace,
          action: () => openFindBar(true),
        },
        { sep: true },
        {
          label: `${overwriteMode ? '✓ ' : '   '}Overwrite Mode`,
          shortcut: shortcuts.edit_overwrite,
          action: () => setOverwriteMode((m) => !m),
        },
        {
          label: 'Toggle Comment',
          shortcut: shortcuts.edit_comment,
          action: toggleCommentLines,
        },
        { label: 'Clear Editor', action: () => guardUnsaved(() => updateCode('')) },
      ],
    },
    {
      id: 'Canvas',
      items: [
        {
          label: canvasMode === 'hidden' ? 'Show Canvas' : 'Hide Canvas',
          shortcut: shortcuts.canvas_toggle,
          action: toggleCanvasPreview,
        },
        {
          label: canvasMode === 'full' ? 'Exit Full Screen' : 'Full Screen Canvas',
          shortcut: shortcuts.canvas_fullscreen,
          action: () => handleCanvasModeChange(canvasMode === 'full' ? 'half' : 'full'),
        },
        { sep: true },
        { label: 'Copy output image to clipboard', action: handleCopyCanvasImage },
        { label: 'Export to Image (PNG)...', action: handleExportCanvasPng },
        { label: 'Export to Drawing (SVG)...', action: handleExportCanvasSvg },
        { label: 'Print Canvas...', action: handlePrintCanvas },
        { sep: true },
        {
          label: 'Reset Canvas',
          action: () => {
            setHadCanvasDrawing(false);
            getInterpreter().resetWorld();
          },
        },
      ],
    },
    {
      id: 'Run',
      items: [
        { label: 'Run', shortcut: shortcuts.run_start, action: () => void handleRun() },
        {
          label: paused ? 'Resume' : 'Pause',
          shortcut: shortcuts.run_pause,
          action: handlePause,
        },
        { label: 'Abort', shortcut: shortcuts.run_abort, action: handleAbort },
        { sep: true },
        ...SPEED_OPTIONS.map((opt) => ({
          label: `${speed === opt.id ? '● ' : '   '}${opt.label}`,
          action: () => setSpeed(opt.id),
        })),
      ],
    },
    {
      id: 'Tools',
      items: [
        {
          label: `${showEditor ? '✓ ' : '   '}Editor`,
          shortcut: shortcuts.tools_editor,
          action: toggleEditorPane,
        },
        {
          label: `${showInspector ? '✓ ' : '   '}Inspector`,
          shortcut: shortcuts.tools_inspector,
          action: () => setShowInspector((s) => !s),
        },
        {
          label: `${showConsoleBar ? '✓ ' : '   '}Console`,
          shortcut: shortcuts.tools_console,
          action: () => {
            setShowConsoleBar((s) => !s);
            setTimeout(() => consoleInputRef.current?.focus(), 30);
          },
        },
        { sep: true },
        {
          label: 'Direction Chooser...',
          shortcut: shortcuts.tools_direction,
          action: () => setDirectionOpen(true),
        },
        {
          label: 'Color Picker...',
          shortcut: shortcuts.tools_color,
          action: () => setColorOpen(true),
        },
        {
          label: 'Change Icon',
          submenu: [
            ...SPRITE_OPTIONS.map((opt) => ({
              label: `${spriteIcon === opt.id ? '● ' : '   '}${opt.label}`,
              action: () => setSpriteIcon(opt.id),
            })),
            { sep: true },
            {
              label: 'Custom Image...',
              action: () => spriteInputRef.current?.click(),
            },
          ],
        },
      ],
    },
    {
      id: 'Settings',
      items: [
        {
          label: 'Color Scheme',
          submenu: THEMES.map((opt) => ({
            label: `${colorScheme === opt.id ? '● ' : '   '}${opt.label}`,
            action: () => setColorScheme(opt.id),
          })),
        },
        {
          label: `Font Size (${fontScalePercent(editorFontSize)}%)`,
          submenu: [
            {
              label: `Increase (${Math.min(APP_FONT_MAX, editorFontSize + 1)}px)`,
              shortcut: 'Ctrl+=',
              action: () => setEditorFontSize((s) => Math.min(APP_FONT_MAX, s + 1)),
            },
            {
              label: `Decrease (${Math.max(APP_FONT_MIN, editorFontSize - 1)}px)`,
              shortcut: 'Ctrl+-',
              action: () => setEditorFontSize((s) => Math.max(APP_FONT_MIN, s - 1)),
            },
            {
              label: 'Reset to 12px (100%)',
              shortcut: 'Ctrl+0',
              action: () => setEditorFontSize(APP_FONT_DEFAULT),
            },
            { sep: true },
            ...APP_FONT_PRESETS.map((preset) => ({
              label: `${editorFontSize === preset.size ? '● ' : '   '}${preset.size}px (${preset.label})`,
              action: () => setEditorFontSize(preset.size),
            })),
          ],
        },
        { sep: true },
        {
          label: `${showEditor ? '✓ ' : '   '}Editor`,
          shortcut: shortcuts.tools_editor,
          action: toggleEditorPane,
        },
        {
          label: `${showInspector ? '✓ ' : '   '}Inspector`,
          shortcut: shortcuts.tools_inspector,
          action: () => setShowInspector((s) => !s),
        },
        {
          label: `${showErrors ? '✓ ' : '   '}Show Errors`,
          action: () => setShowErrors((s) => !s),
        },
        {
          label: `${showLineNumbers ? '✓ ' : '   '}Show Line Numbers`,
          shortcut: shortcuts.settings_line_numbers,
          action: () => setShowLineNumbers((s) => !s),
        },
        {
          label: `${syntaxHighlight ? '✓ ' : '   '}Highlight Syntax`,
          action: () => setSyntaxHighlight((s) => !s),
        },
        { sep: true },
        { label: 'Editor & Theme Settings...', action: () => setEditorSettingsOpen(true) },
        { label: 'Configure Shortcuts...', action: () => setShortcutsOpen(true) },
      ],
    },
    {
      id: 'Help',
      items: [
        {
          label: cursorWord ? `Help on: ${cursorWord}` : 'Help on: <word>',
          shortcut: shortcuts.help_context,
          action: () => openContextHelp(cursorWord),
        },
        {
          label: 'Kturtle Handbook (Offline)',
          action: () => {
            setHandbookPage('index.html');
            setHandbookOpen(true);
          },
        },
        {
          label: 'TurtleScript Reference',
          action: () => {
            setHelpTerm(null);
            setHelpOpen(true);
          },
        },
        {
          label: 'KDE Kturtle Script Guide (Online)',
          href: 'https://docs.kde.org/stable_kf6/en/kturtle/kturtle/',
        },
        { label: 'Keyboard Shortcuts...', action: () => setShortcutsOpen(true) },
        { sep: true },
        { label: 'About Kturtle', action: () => setAboutOpen(true) },
      ],
    },
  ];

  const barSurface = darkMode
    ? 'bg-[#2a2e32] border-[#3d4247] text-[#eff0f1]'
    : 'bg-[#eff0f1] border-[#cfd3d6] text-[#232629]';
  const paneSurface = darkMode
    ? 'bg-[#1b1e20] border-[#3d4247]'
    : 'bg-[#fcfcfc] border-[#c5c9cc]';
  const paneHeader = darkMode
    ? 'bg-[#2a2e32] border-[#3d4247] text-[#eff0f1]'
    : 'bg-[#eff0f1] border-[#d4d6d8] text-[#232629]';
  const subtleBtn = darkMode
    ? 'hover:bg-[#3daee9]/20 text-[#c9d0d6] hover:text-white'
    : 'hover:bg-[#3daee9]/15 text-[#4d565d] hover:text-[#232629]';
  const toggledBtn = darkMode
    ? 'bg-[#3b4249] border-[#535c66] text-[#eff0f1]'
    : 'bg-[#dce3e8] border-[#b4bec5] text-[#232629]';
  const popoverSurface = darkMode
    ? 'bg-[#2a2e32]/98 border-[#4f565e] text-[#eff0f1]'
    : 'bg-[#fcfcfc]/98 border-[#bfc4c8] text-[#232629]';
  const fmtTip = (label: string, key?: string) => (key ? `${label} (${key})` : label);

  const currentRelFile = getProjectRelPath({ name: filename, folder: activeFolder });

  const handleWorkspaceTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (scriptsDrawerOpen || assistantOpen) return;
    const t = e.touches[0];
    if (!t || t.clientX > 24) return;
    edgeSwipeRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleWorkspaceTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = edgeSwipeRef.current;
    edgeSwipeRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    if (dx > 55 && dy < 45) {
      setScriptsDrawerOpen(true);
    }
  };

  return (
    <div
      className="flex flex-col w-full h-full overflow-hidden"
      style={{ backgroundColor: theme.appBg, color: theme.text }}
      onTouchStart={handleWorkspaceTouchStart}
      onTouchEnd={handleWorkspaceTouchEnd}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".turtle,.txt"
        className="hidden"
        onChange={handleOpenFile}
      />
      <input
        ref={spriteInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleCustomSpriteUpload}
      />

      {/* Refined frosted-glass top bar (no fake minimize/maximize buttons) */}
      <div
        className="relative min-h-[24px] py-0.5 shrink-0 backdrop-blur-md border-b flex items-center justify-center px-8 text-[11px] select-none gap-1.5"
        style={{
          background: `linear-gradient(to bottom, ${theme.titleFrom}, ${theme.titleTo})`,
          borderColor: theme.titleBorder,
          color: theme.text,
          boxShadow: theme.isDark
            ? 'inset 0 1px 0 rgba(255,255,255,0.08)'
            : 'inset 0 1px 0 rgba(255,255,255,0.85)',
        }}
      >
        <img
          src="/assets/kturtle/kturtle.png"
          alt="Kturtle"
          className="w-4 h-4 object-contain shrink-0"
        />
        <span className="font-semibold tracking-[0.01em] truncate">
          {filename}
          {dirty ? ' *' : ''} — Kturtle
        </span>
        <button
          type="button"
          onClick={() => setAssistantOpen((o) => !o)}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] flex items-center justify-center rounded-[2px] opacity-65 hover:opacity-100 transition-opacity"
          style={{ color: theme.text }}
          aria-label="Assistant"
        >
          <MessageSquare className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Compact KTurtle Menu Bar (fixed popover rendered outside to prevent overflow clipping) */}
      <div
        className="relative min-h-[23px] py-0.5 shrink-0 backdrop-blur-sm border-b flex items-center px-0.5 text-[11px] overflow-x-auto breeze-scroll"
        style={{
          backgroundColor: theme.barBg,
          borderColor: theme.barBorder,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {menus.map((menu) => (
          <button
            key={menu.id}
            type="button"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (openMenu === menu.id) {
                setOpenMenu(null);
                setActiveSubmenuLabel(null);
              } else {
                setSpeedMenuOpen(false);
                setActiveSubmenuLabel(null);
                setMenuAnchor({
                  left: Math.max(4, Math.min(rect.left, window.innerWidth - 236)),
                  top: rect.bottom + 2,
                });
                setOpenMenu(menu.id);
              }
            }}
            onMouseEnter={(e) => {
              if (!openMenu || openMenu === menu.id) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setActiveSubmenuLabel(null);
              setMenuAnchor({
                left: Math.max(4, Math.min(rect.left, window.innerWidth - 236)),
                top: rect.bottom + 2,
              });
              setOpenMenu(menu.id);
            }}
            className={`px-1.5 py-0.5 rounded-[2px] whitespace-nowrap shrink-0 transition-colors ${
              openMenu === menu.id
                ? darkMode
                  ? 'bg-[#3daee9]/30 text-[#9bd6ff]'
                  : 'bg-[#3daee9]/20 text-[#1d5b85]'
                : darkMode
                ? 'hover:bg-[#3daee9]/20 text-[#eff0f1]'
                : 'hover:bg-[#3daee9]/15 text-[#232629]'
            }`}
          >
            {menu.id}
          </button>
        ))}
      </div>

      {/* Single-row Compact Toolbar */}
      <div
        className="shrink-0 min-h-[32px] py-1 border-b flex items-center gap-0.5 px-1.5 text-[11px] overflow-x-auto breeze-scroll"
        style={{
          backgroundColor: theme.barBg,
          borderColor: theme.barBorder,
          color: theme.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleNew}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] whitespace-nowrap shrink-0 ${subtleBtn}`}
          title={fmtTip('New', shortcuts.file_new)}
        >
          <FileText className="w-3.5 h-3.5" />
          <span className="hidden md:inline">New</span>
        </button>

        <button
          type="button"
          onClick={() => setScriptsDrawerOpen(true)}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] whitespace-nowrap shrink-0 ${subtleBtn}`}
          title="Workspace Files (swipe from left edge)"
          aria-label="Workspace Files"
        >
          <Folder className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Files</span>
        </button>

        <button
          type="button"
          onClick={() => setProjectsOpen(true)}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] whitespace-nowrap shrink-0 ${subtleBtn}`}
          title={fmtTip('Saved Projects', shortcuts.file_open)}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Open</span>
        </button>

        <button
          type="button"
          onClick={handleSaveInternal}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] whitespace-nowrap shrink-0 ${
            dirty
              ? darkMode
                ? 'hover:bg-[#3daee9]/20 text-[#6cb6ff] font-medium'
                : 'hover:bg-[#3daee9]/15 text-[#154c73] font-medium'
              : subtleBtn
          }`}
          title={fmtTip('Save Project', shortcuts.file_save)}
        >
          <Save className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Save</span>
        </button>

        {/* Mobile-only Undo/Redo buttons (20-step history; desktop uses external keyboard) */}
        <div
          className="md:hidden h-4 w-[1px] mx-0.5 shrink-0"
          style={{ backgroundColor: theme.divider }}
        />
        <button
          type="button"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          className={`md:hidden h-[24px] w-[24px] flex items-center justify-center rounded-[2px] shrink-0 ${
            undoStack.length === 0 ? 'opacity-35 cursor-default' : subtleBtn
          }`}
          title={`Undo (${undoStack.length}/20)`}
          aria-label="Undo"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={redoStack.length === 0}
          className={`md:hidden h-[24px] w-[24px] flex items-center justify-center rounded-[2px] shrink-0 ${
            redoStack.length === 0 ? 'opacity-35 cursor-default' : subtleBtn
          }`}
          title="Redo"
          aria-label="Redo"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div
          className="h-4 w-[1px] mx-0.5 shrink-0"
          style={{ backgroundColor: theme.divider }}
        />

        {/* Run button with fixed speed dropdown */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => void handleRun()}
            className={`h-[24px] flex items-center gap-1 pl-2 pr-1 rounded-l-[2px] border whitespace-nowrap font-medium ${
              darkMode
                ? 'bg-[#1c4b6e] hover:bg-[#235c86] active:bg-[#163a57] border-[#3daee9]/50 text-[#d4edff]'
                : 'bg-[#e3f2fd] hover:bg-[#cfe8fa] active:bg-[#b8ddf7] border-[#9cc9ea] text-[#154c73]'
            }`}
            title={fmtTip('Run', shortcuts.run_start)}
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (speedMenuOpen) {
                setSpeedMenuOpen(false);
              } else {
                setOpenMenu(null);
                setActiveSubmenuLabel(null);
                setSpeedMenuAnchor({
                  left: Math.max(4, Math.min(rect.left - 80, window.innerWidth - 210)),
                  top: rect.bottom + 2,
                });
                setSpeedMenuOpen(true);
              }
            }}
            className={`h-[24px] px-1 rounded-r-[2px] border border-l-0 ${
              darkMode
                ? 'bg-[#1c4b6e] hover:bg-[#235c86] border-[#3daee9]/50 text-[#d4edff]'
                : 'bg-[#e3f2fd] hover:bg-[#cfe8fa] border-[#9cc9ea] text-[#154c73]'
            }`}
            aria-label="Execution speed"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={handlePause}
          disabled={!running}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] whitespace-nowrap shrink-0 ${
            running
              ? paused
                ? darkMode
                  ? 'bg-[#3daee9]/30 text-[#9bd6ff]'
                  : 'bg-[#3daee9]/20 text-[#1d5b85]'
                : subtleBtn
              : 'text-[#7f8c8d]/60 cursor-default'
          }`}
          title={fmtTip('Pause', shortcuts.run_pause)}
        >
          <Pause className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">{paused ? 'Resume' : 'Pause'}</span>
        </button>

        <button
          type="button"
          onClick={handleAbort}
          disabled={!running}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] whitespace-nowrap shrink-0 ${
            running
              ? darkMode
                ? 'hover:bg-[#5c262b] text-[#ff8f98]'
                : 'hover:bg-[#f8d7da] text-[#a80000]'
              : 'text-[#7f8c8d]/60 cursor-default'
          }`}
          title={fmtTip('Abort', shortcuts.run_abort)}
        >
          <CircleSlash className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Abort</span>
        </button>

        <div className="flex-1" />

        {/* Console quick toggle button */}
        <button
          type="button"
          onClick={() => {
            setShowConsoleBar((s) => !s);
            setTimeout(() => consoleInputRef.current?.focus(), 40);
          }}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] border whitespace-nowrap shrink-0 ${
            showConsoleBar ? toggledBtn : `bg-transparent border-transparent ${subtleBtn}`
          }`}
          title={fmtTip('Console', shortcuts.tools_console)}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Console</span>
        </button>

        {/* Editor toggle button right beside Canvas button */}
        <button
          type="button"
          onClick={toggleEditorPane}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] border whitespace-nowrap shrink-0 ${
            showEditor && canvasMode !== 'full'
              ? toggledBtn
              : `bg-transparent border-transparent ${subtleBtn}`
          }`}
          title={fmtTip('Toggle Editor', shortcuts.tools_editor)}
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>Editor</span>
        </button>

        {/* Canvas Preview toggle button */}
        <button
          type="button"
          onClick={toggleCanvasPreview}
          className={`h-[24px] flex items-center gap-1 px-1.5 rounded-[2px] border whitespace-nowrap shrink-0 ${
            canvasMode !== 'hidden'
              ? toggledBtn
              : `bg-transparent border-transparent ${subtleBtn}`
          }`}
          title={fmtTip('Toggle Canvas', shortcuts.canvas_toggle)}
        >
          {canvasMode === 'hidden' ? (
            <Eye className="w-3.5 h-3.5" />
          ) : (
            <EyeOff className="w-3.5 h-3.5" />
          )}
          <span>Canvas</span>
        </button>
      </div>

      {/* Slim collapsible Console command strip */}
      {showConsoleBar && (
        <div
          className={`shrink-0 min-h-[29px] py-1 border-b px-1.5 flex items-center gap-1 text-[11px] ${
            darkMode
              ? 'bg-[#232629] border-[#3d4247]'
              : 'bg-[#e9ebed] border-[#cfd3d6]'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <span className={`shrink-0 ${darkMode ? 'text-[#b6bec4]' : 'text-[#4d565d]'}`}>
            Console:
          </span>
          <div
            className={`relative flex-1 flex items-center border focus-within:border-[#3daee9] rounded-[2px] min-h-[22px] py-0.5 ${
              darkMode ? 'bg-[#1b1e20] border-[#454b52]' : 'bg-white border-[#bfc4c8]'
            }`}
          >
            <input
              ref={consoleInputRef}
              id="kturtle-console"
              type="text"
              value={consoleText}
              onChange={(e) => setConsoleText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleExecuteConsole();
                }
              }}
              placeholder="forward 50"
              className={`w-full h-full px-1.5 text-[11px] kturtle-mono bg-transparent outline-none ${
                darkMode ? 'text-[#eff0f1]' : 'text-[#232629]'
              }`}
            />
            {consoleHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setConsoleHistoryOpen((o) => !o)}
                className="px-1 h-full text-[#7f8c8d] hover:text-[#3daee9]"
                aria-label="Console history"
              >
                <ChevronDown className="w-3 h-3" />
              </button>
            )}
            {consoleHistoryOpen && (
              <div
                className={`absolute left-0 right-0 top-full mt-0.5 border shadow-md rounded-[2px] py-0.5 z-[1000] max-h-36 overflow-auto ${popoverSurface}`}
              >
                {consoleHistory.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => {
                      setConsoleText(h);
                      setConsoleHistoryOpen(false);
                      consoleInputRef.current?.focus();
                    }}
                    className="w-full text-left px-2 py-1 text-[11px] kturtle-mono hover:bg-[#3daee9] hover:text-white truncate"
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleExecuteConsole()}
            className={`h-[21px] px-2 rounded-[2px] border hover:border-[#3daee9] whitespace-nowrap ${
              darkMode
                ? 'bg-[#31363b] border-[#4f565e] text-[#eff0f1]'
                : 'bg-[#fcfcfc] border-[#bfc4c8] text-[#232629]'
            }`}
          >
            Run
          </button>
          <button
            type="button"
            onClick={() => setShowConsoleBar(false)}
            className="p-0.5 text-[#7f8c8d] hover:text-[#3daee9]"
            aria-label="Hide console"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline error bar */}
      {showErrors && errorState && (
        <div
          className={`shrink-0 flex items-center justify-between px-2 py-0.5 border-b text-[11px] ${
            darkMode
              ? 'bg-[#5c262b] border-[#7a3339] text-[#ffd4d8]'
              : 'bg-[#f8d7da] border-[#e5b3b8] text-[#721c24]'
          }`}
        >
          <span className="truncate">
            {errorState.file ? `${errorState.file} — ` : ''}Line {errorState.line}: {errorState.msg}
          </span>
          <button
            type="button"
            onClick={() => setErrorState(null)}
            className="ml-2 p-0.5 hover:bg-black/15 rounded"
            aria-label="Dismiss error"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Main Dock Area */}
      <div
        ref={dockAreaRef}
        className="flex-1 min-h-0 flex flex-col lg:flex-row gap-0.5 p-0.5 sm:gap-1 sm:p-1 overflow-hidden"
        style={{ backgroundColor: theme.appBg }}
      >
        {showEditor && canvasMode !== 'full' && (
          <section
            className={
              canvasMode === 'hidden'
                ? `flex flex-col flex-1 min-w-0 min-h-0 border rounded-[2px] overflow-hidden ${paneSurface}`
                : `flex flex-col flex-1 lg:w-[320px] xl:w-[360px] lg:flex-none min-w-0 min-h-[90px] border rounded-[2px] overflow-hidden ${paneSurface}`
            }
          >
            <div
              className={`min-h-[28px] shrink-0 border-b flex items-stretch gap-0.5 pl-1 pr-1 text-[11px] ${paneHeader}`}
            >
              <button
                type="button"
                onClick={() => setScriptsDrawerOpen(true)}
                title="Open Workspace Files"
                className={`shrink-0 my-0.5 px-1.5 rounded-[2px] flex items-center gap-1 max-w-[110px] transition-colors ${
                  darkMode
                    ? 'text-[#9bd6ff] hover:bg-[#3daee9]/20'
                    : 'text-[#154c73] hover:bg-[#3daee9]/15'
                }`}
              >
                {normalizeRelFolder(activeFolder) ? (
                  <>
                    <FolderOpen className="w-3 h-3 shrink-0" />
                    <span className="truncate font-medium">
                      {normalizeRelFolder(activeFolder).split('/').pop()}/
                    </span>
                  </>
                ) : (
                  <Folder className="w-3 h-3 shrink-0" />
                )}
              </button>

              <div className="flex-1 min-w-0 flex items-stretch overflow-x-auto no-scrollbar">
                {(() => {
                  const normFolder = normalizeRelFolder(activeFolder);
                  const folderTabs = normFolder
                    ? savedProjects
                        .filter((p) => normalizeRelFolder(p.folder) === normFolder)
                        .sort((a, b) =>
                          a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
                        )
                    : activeProjectId
                      ? savedProjects
                          .filter((p) => normalizeRelFolder(p.folder) === '')
                          .sort((a, b) =>
                            a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
                          )
                      : [];
                  const hasActiveInTabs = folderTabs.some((p) => p.id === activeProjectId);
                  return (
                    <>
                      {!hasActiveInTabs && (
                        <button
                          ref={(el) => {
                            activeTabElRef.current = el;
                          }}
                          type="button"
                          className={`shrink-0 px-2 flex items-center gap-1 border-b-2 border-[#3daee9] font-medium whitespace-nowrap ${
                            darkMode
                              ? 'bg-[#232629] text-[#eff0f1]'
                              : 'bg-white text-[#232629]'
                          }`}
                        >
                          <span className="max-w-[140px] truncate">
                            {ensureTurtleFilename(filename)}
                          </span>
                          {dirty && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#3daee9] shrink-0"
                              title="Unsaved changes"
                            />
                          )}
                        </button>
                      )}
                      {folderTabs.map((proj) => {
                        const isActive = proj.id === activeProjectId;
                        const isTabDirty = isActive ? dirty : Boolean(draftDirtyIds[proj.id]);
                        return (
                          <button
                            key={proj.id}
                            ref={
                              isActive
                                ? (el) => {
                                    activeTabElRef.current = el;
                                  }
                                : undefined
                            }
                            type="button"
                            onClick={() => handleOpenSavedProject(proj)}
                            className={`shrink-0 px-2 flex items-center gap-1 border-b-2 transition-colors whitespace-nowrap ${
                              isActive
                                ? darkMode
                                  ? 'border-[#3daee9] bg-[#232629] text-[#eff0f1] font-medium'
                                  : 'border-[#3daee9] bg-white text-[#232629] font-medium'
                                : darkMode
                                  ? 'border-transparent text-[#9ea7ad] hover:text-[#eff0f1] hover:bg-[#3daee9]/10'
                                  : 'border-transparent text-[#5f6970] hover:text-[#232629] hover:bg-[#3daee9]/10'
                            }`}
                          >
                            <span className="max-w-[130px] truncate">
                              {ensureTurtleFilename(proj.name)}
                            </span>
                            {isTabDirty && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[#3daee9] shrink-0"
                                title="Unsaved changes"
                              />
                            )}
                          </button>
                        );
                      })}
                    </>
                  );
                })()}

                {tabNewFileOpen ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = tabNewFileName.trim();
                      if (clean) {
                        handleCreateFileInFolder(clean, activeFolder);
                      }
                      setTabNewFileName('');
                      setTabNewFileOpen(false);
                    }}
                    className="shrink-0 flex items-center gap-0.5 px-1"
                  >
                    <input
                      ref={tabNewFileInputRef}
                      type="text"
                      value={tabNewFileName}
                      onChange={(e) => setTabNewFileName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setTabNewFileName('');
                          setTabNewFileOpen(false);
                        }
                      }}
                      placeholder="name.turtle"
                      className={`w-[100px] h-[20px] px-1.5 text-[11px] rounded-[2px] border focus:outline-none focus:border-[#3daee9] ${
                        darkMode
                          ? 'bg-[#1f2326] border-[#4d5359] text-[#eff0f1]'
                          : 'bg-white border-[#bfc4c8] text-[#232629]'
                      }`}
                    />
                    <button
                      type="submit"
                      className="p-0.5 rounded hover:bg-[#3daee9]/20 text-[#3daee9]"
                      aria-label="Create file"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTabNewFileName('');
                        setTabNewFileOpen(false);
                      }}
                      className="p-0.5 rounded hover:bg-[#3daee9]/20 text-[#7f8c8d]"
                      aria-label="Cancel new file"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setTabNewFileName('');
                      setTabNewFileOpen(true);
                    }}
                    className="shrink-0 my-0.5 px-1.5 rounded-[2px] flex items-center justify-center hover:bg-[#3daee9]/20 text-[#7f8c8d] hover:text-[#3daee9]"
                    title={
                      normalizeRelFolder(activeFolder)
                        ? `New file in ${normalizeRelFolder(activeFolder)}/`
                        : 'New file'
                    }
                    aria-label="New file"
                  >
                    <FilePlus className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleCloseEditor}
                className="shrink-0 self-center p-0.5 rounded hover:bg-[#3daee9]/20 text-[#7f8c8d] hover:text-[#3daee9]"
                aria-label="Close Editor"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <KTurtleEditor
              code={code}
              onChange={(val) => updateCode(val)}
              showLineNumbers={showLineNumbers}
              syntaxHighlight={syntaxHighlight}
              activeLine={activeLine}
              errorLine={
                showErrors &&
                errorState &&
                (!errorState.file ||
                  errorState.file.toLowerCase() === currentRelFile.toLowerCase())
                  ? errorState.line
                  : null
              }
              onCursorChange={(line, column) => setCursorPos({ line, column })}
              onWordChange={setCursorWord}
              textareaRef={editorTextareaRef}
              findOpen={findOpen}
              onCloseFind={() => setFindOpen(false)}
              replaceOpen={replaceOpen}
              onCloseReplace={() => setReplaceOpen(false)}
              findNavCommand={findNavCommand}
              overwriteMode={overwriteMode}
              theme={theme}
              fontSize={editorFontSize}
              lineSpacing={editorLineSpacing}
              tabSize={editorTabSize}
              fontFamily={editorFontFamily}
            />
          </section>
        )}

        {showEditor && canvasMode === 'half' && (
          <div
            onPointerDown={handleSplitPointerDown}
            onPointerMove={handleSplitPointerMove}
            onPointerUp={handleSplitPointerUp}
            onPointerCancel={handleSplitPointerUp}
            className="lg:hidden h-[9px] shrink-0 flex items-center justify-center cursor-row-resize touch-none select-none"
            aria-label="Resize editor and canvas"
          >
            <span
              className={`w-9 h-[3px] rounded-full ${
                darkMode ? 'bg-[#4f565e]' : 'bg-[#b9bec2]'
              }`}
            />
          </div>
        )}

        <PannableCanvas
          mode={canvasMode}
          onModeChange={handleCanvasModeChange}
          canvasRef={canvasRef}
          turtleState={turtleState}
          activeLine={activeLine}
          running={running}
          heightStyle={`${canvasSharePct}%`}
          spriteSrc={spriteIcon}
          theme={theme}
        />

        {showInspector && canvasMode !== 'full' && (
          <section
            className={`flex flex-col lg:w-[230px] xl:w-[255px] h-[34%] lg:h-full shrink-0 border rounded-[2px] overflow-hidden ${paneSurface}`}
          >
            <div
              className={`min-h-[22px] py-0.5 shrink-0 border-b px-1.5 flex items-center justify-between text-[11px] ${paneHeader}`}
            >
              <span className="font-medium">Inspector</span>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="p-0.5 rounded hover:bg-[#3daee9]/20 text-[#7f8c8d] hover:text-[#3daee9]"
                aria-label="Close Inspector"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <div
              className={`flex border-b text-[11px] shrink-0 ${
                darkMode
                  ? 'border-[#3d4247] bg-[#232629]'
                  : 'border-[#d4d6d8] bg-[#e9ebed]'
              }`}
            >
              {(['variables', 'functions', 'tree'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setInspectorTab(tab)}
                  className={`flex-1 py-0.5 capitalize transition-colors border-r last:border-r-0 ${
                    darkMode ? 'border-[#3d4247]' : 'border-[#d4d6d8]'
                  } ${
                    inspectorTab === tab
                      ? darkMode
                        ? 'bg-[#1b1e20] text-[#eff0f1] font-medium'
                        : 'bg-[#fcfcfc] text-[#232629] font-medium'
                      : darkMode
                      ? 'text-[#a3abb2] hover:bg-[#2f3439]'
                      : 'text-[#5a6066] hover:bg-[#f2f3f4]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div
              className={`flex-1 min-h-0 overflow-auto breeze-scroll ${
                darkMode ? 'bg-[#1b1e20]' : 'bg-[#fcfcfc]'
              }`}
            >
              {inspectorTab === 'variables' && (
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr
                      className={`border-b text-left ${
                        darkMode
                          ? 'bg-[#2a2e32] border-[#3d4247] text-[#a3abb2]'
                          : 'bg-[#eff0f1] border-[#d4d6d8] text-[#5a6066]'
                      }`}
                    >
                      <th
                        className={`font-normal py-0.5 px-1.5 border-r ${
                          darkMode ? 'border-[#3d4247]' : 'border-[#d4d6d8]'
                        }`}
                      >
                        name
                      </th>
                      <th
                        className={`font-normal py-0.5 px-1.5 border-r ${
                          darkMode ? 'border-[#3d4247]' : 'border-[#d4d6d8]'
                        }`}
                      >
                        value
                      </th>
                      <th className="font-normal py-0.5 px-1.5">type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {variables.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-1.5 px-1.5 text-[#7f8c8d]">
                          No variables
                        </td>
                      </tr>
                    ) : (
                      variables.map((v) => (
                        <tr
                          key={v.name}
                          className={`border-b ${
                            darkMode
                              ? 'border-[#2f3439] hover:bg-[#1c3d57]'
                              : 'border-[#eceeef] hover:bg-[#e3f2fd]/50'
                          }`}
                        >
                          <td
                            className={`py-0.5 px-1.5 kturtle-mono ${
                              darkMode ? 'text-[#c995ff]' : 'text-[#8b008b]'
                            }`}
                          >
                            ${v.name}
                          </td>
                          <td className="py-0.5 px-1.5 kturtle-mono">{String(v.value)}</td>
                          <td className="py-0.5 px-1.5 text-[#7f8c8d]">{v.type}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {inspectorTab === 'functions' && (
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr
                      className={`border-b text-left ${
                        darkMode
                          ? 'bg-[#2a2e32] border-[#3d4247] text-[#a3abb2]'
                          : 'bg-[#eff0f1] border-[#d4d6d8] text-[#5a6066]'
                      }`}
                    >
                      <th
                        className={`font-normal py-0.5 px-1.5 border-r ${
                          darkMode ? 'border-[#3d4247]' : 'border-[#d4d6d8]'
                        }`}
                      >
                        name
                      </th>
                      <th className="font-normal py-0.5 px-1.5">parameters</th>
                    </tr>
                  </thead>
                  <tbody>
                    {functions.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="py-1.5 px-1.5 text-[#7f8c8d]">
                          No functions
                        </td>
                      </tr>
                    ) : (
                      functions.map((fn) => (
                        <tr
                          key={fn.name}
                          className={`border-b ${
                            darkMode
                              ? 'border-[#2f3439] hover:bg-[#1c3d57]'
                              : 'border-[#eceeef] hover:bg-[#e3f2fd]/50'
                          }`}
                        >
                          <td className="py-0.5 px-1.5 kturtle-mono font-medium">{fn.name}</td>
                          <td
                            className={`py-0.5 px-1.5 kturtle-mono ${
                              darkMode ? 'text-[#c995ff]' : 'text-[#8b008b]'
                            }`}
                          >
                            {fn.params.join(', ') || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {inspectorTab === 'tree' && (
                <div className="py-0.5">
                  {astTree ? (
                    <AstTreeItem node={astTree} darkMode={darkMode} />
                  ) : (
                    <div className="px-1.5 py-1 text-[11px] text-[#7f8c8d]">No syntax tree</div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Ultra-compact KTurtle Status Bar */}
      <footer
        className="min-h-[18px] py-0.5 shrink-0 border-t px-2 flex items-center justify-between gap-2 text-[10px] select-none overflow-hidden"
        style={{
          backgroundColor: theme.barBg,
          borderColor: theme.barBorder,
          color: theme.text,
        }}
      >
        <span className="truncate" style={{ color: theme.accentText }}>
          {statusNotice || ''}
        </span>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden sm:inline">English [built in]</span>
          <span className="tabular-nums whitespace-nowrap">
            Ln {cursorPos.line}, Col {cursorPos.column}
          </span>
          <button
            type="button"
            onClick={() => setOverwriteMode((m) => !m)}
            className={`px-1 rounded-[1px] hover:bg-[#3daee9]/20 ${
              overwriteMode
                ? darkMode
                  ? 'text-[#f6a168] font-semibold'
                  : 'text-[#8b0000] font-semibold'
                : ''
            }`}
            title={fmtTip('Toggle Overwrite Mode', shortcuts.edit_overwrite)}
          >
            {overwriteMode ? 'OVR' : 'INS'}
          </button>
          <span className="truncate max-w-[110px]">{filename}</span>
        </div>
      </footer>

      {/* Dialogs */}
      {projectsOpen && (
        <SavedProjectsDialog
          projects={savedProjects}
          activeProjectId={activeProjectId}
          darkMode={darkMode}
          onOpen={handleOpenSavedProject}
          onDelete={handleDeleteFileById}
          onRename={handleRenameFileById}
          onRefreshScripts={syncDiskScripts}
          onClose={() => setProjectsOpen(false)}
        />
      )}

      <ScriptsDrawer
        open={scriptsDrawerOpen}
        onClose={() => setScriptsDrawerOpen(false)}
        darkMode={darkMode}
        projects={savedProjects}
        folders={folders}
        activeProjectId={activeProjectId}
        currentFolder={activeFolder}
        onChangeFolder={setActiveFolder}
        onOpenProject={handleOpenSavedProject}
        onCreateFile={handleCreateFileInFolder}
        onCreateFolder={handleCreateFolderInWorkspace}
        onRenameFile={handleRenameFileById}
        onDeleteFile={handleDeleteFileById}
        onMoveFile={handleMoveFileById}
        onRenameFolder={handleRenameFolderInWorkspace}
        onDeleteFolder={handleDeleteFolderInWorkspace}
        onRefreshScripts={syncDiskScripts}
      />

      {saveAsOpen && (
        <SaveAsDialog
          initialName={filename}
          folder={activeFolder}
          darkMode={darkMode}
          onSave={handleSaveAsSubmit}
          onClose={() => {
            setSaveAsOpen(false);
            afterSaveActionRef.current = null;
          }}
        />
      )}

      {directionOpen && (
        <DirectionChooserDialog
          darkMode={darkMode}
          onInsert={insertAtCursor}
          onClose={() => setDirectionOpen(false)}
        />
      )}

      {colorOpen && (
        <ColorPickerDialog
          darkMode={darkMode}
          onInsert={insertAtCursor}
          onClose={() => setColorOpen(false)}
        />
      )}

      {helpOpen && (
        <HelpReferenceDialog
          highlightTerm={helpTerm}
          darkMode={darkMode}
          onOpenHandbook={(page) => {
            setHandbookPage(page || 'index.html');
            setHandbookOpen(true);
          }}
          onClose={() => setHelpOpen(false)}
        />
      )}

      {handbookOpen && (
        <OfflineHandbookDialog
          initialPage={handbookPage}
          fontScale={editorFontSize / APP_FONT_DEFAULT}
          darkMode={darkMode}
          onClose={() => setHandbookOpen(false)}
        />
      )}

      {shortcutsOpen && (
        <ConfigureShortcutsDialog
          shortcuts={shortcuts}
          darkMode={darkMode}
          onChange={handleShortcutChange}
          onResetAll={handleResetShortcuts}
          onClose={() => setShortcutsOpen(false)}
        />
      )}

      {editorSettingsOpen && (
        <EditorSettingsDialog
          themeId={colorScheme}
          fontSize={editorFontSize}
          lineSpacing={editorLineSpacing}
          tabSize={editorTabSize}
          fontFamily={editorFontFamily}
          onThemeChange={setColorScheme}
          onFontSizeChange={setEditorFontSize}
          onLineSpacingChange={setEditorLineSpacing}
          onTabSizeChange={setEditorTabSize}
          onFontFamilyChange={setEditorFontFamily}
          onResetDefaults={() => {
            setColorScheme('breeze-light');
            setEditorFontSize(12);
            setEditorLineSpacing(1.5);
            setEditorTabSize(2);
            setEditorFontFamily('ibm-plex');
          }}
          onClose={() => setEditorSettingsOpen(false)}
        />
      )}

      <KTurtleAssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        messages={assistantMessages}
        loading={assistantLoading}
        theme={theme}
        onClear={() => {
          setAssistantMessages([]);
          clearChatHistory();
        }}
        onSend={async (text) => {
          const userMsg: AssistantMessage = {
            id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'user',
            text,
            createdAt: Date.now(),
          };
          const nextHistory = [...assistantMessages, userMsg];
          setAssistantMessages(nextHistory);
          setAssistantLoading(true);

          const rawReply = await sendAssistantMessage(nextHistory, {
            filename,
            code,
            errorLine: errorState?.line ?? null,
            errorMessage: errorState?.msg ?? null,
            savedProjects: savedProjects.map((p) => p.name),
            canvasWidth: turtleState.canvasWidth,
            canvasHeight: turtleState.canvasHeight,
            turtleX: Math.round(turtleState.x),
            turtleY: Math.round(turtleState.y),
            direction: Math.round(turtleState.direction),
            penDown: turtleState.penDown,
          });

          const { displayText, actions } = parseAssistantReply(rawReply);
          const appliedLabels: string[] = [];
          let latestCode = code;
          let shouldRunWithCode: string | null = null;
          let shouldCloseDrawerForRun = false;

          const runAction = (act: AssistantAction) => {
            if (act.type === 'set_code') {
              latestCode = act.code;
              updateCode(act.code);
              setShowEditor(true);
              if (canvasMode === 'full') setCanvasMode('half');
              appliedLabels.push('Updated editor');
            } else if (act.type === 'fix_and_run') {
              latestCode = act.code;
              updateCode(act.code);
              shouldRunWithCode = act.code;
              shouldCloseDrawerForRun = true;
              appliedLabels.push('Updated & running');
            } else if (act.type === 'run') {
              if (act.code) {
                latestCode = act.code;
                updateCode(act.code);
              }
              shouldRunWithCode = act.code || latestCode;
              shouldCloseDrawerForRun = true;
              appliedLabels.push('Running on canvas');
            } else if (act.type === 'save_as') {
              const codeToSave = act.code ?? latestCode;
              if (act.code) {
                latestCode = act.code;
                updateCode(act.code);
              }
              const { projects, saved } = upsertProject(
                savedProjects,
                act.name,
                codeToSave,
                null,
                activeFolder
              );
              setSavedProjects(projects);
              setActiveProjectId(saved.id);
              setFilename(saved.name);
              setActiveFolder(normalizeRelFolder(saved.folder));
              setDirty(false);
              pushRecentItem({ name: saved.name, source: 'project', id: saved.id });
              void exportTurtleFile(saved.name, codeToSave, saved.folder).then((res) => {
                flashNotice(
                  res.ok && res.location ? `Saved ${res.location}` : `Saved "${saved.name}"`
                );
              });
              appliedLabels.push(`Saved "${saved.name}"`);
            } else if (act.type === 'open_project') {
              const targetLower = act.name.toLowerCase();
              const proj = savedProjects.find((p) => p.name.toLowerCase() === targetLower);
              if (proj) {
                handleOpenSavedProject(proj);
                appliedLabels.push(`Opened "${proj.name}"`);
              } else {
                const ex = TURTLE_EXAMPLES.find((e) => e.name.toLowerCase() === targetLower);
                if (ex) {
                  loadExample(ex.name, ex.code);
                  appliedLabels.push(`Opened "${ex.name}"`);
                }
              }
            } else if (act.type === 'reset_canvas') {
              handleAbort();
              getInterpreter().resetWorld();
              setHadCanvasDrawing(false);
              setErrorState(null);
              appliedLabels.push('Canvas reset');
            } else if (act.type === 'open_canvas') {
              setCanvasMode((prev) => (prev === 'hidden' ? (showEditor ? 'half' : 'full') : prev));
              appliedLabels.push('Opened canvas');
            }
          };

          for (const act of actions) {
            runAction(act);
          }

          const replyMsg: AssistantMessage = {
            id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: displayText,
            actions: appliedLabels.length > 0 ? appliedLabels : undefined,
            createdAt: Date.now(),
          };
          setAssistantMessages((prev) => [...prev, replyMsg]);
          setAssistantLoading(false);

          if (shouldRunWithCode !== null) {
            if (shouldCloseDrawerForRun) setAssistantOpen(false);
            setCanvasMode((prev) => (prev === 'hidden' ? (showEditor ? 'half' : 'full') : prev));
            void handleRun(shouldRunWithCode, false);
          }
        }}
      />

      {aboutOpen && (
        <div
          className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setAboutOpen(false)}
        >
          <div
            className={`w-full max-w-[320px] border rounded-[4px] shadow-xl overflow-hidden ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
                : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
              <span>About Kturtle</span>
              <button type="button" onClick={() => setAboutOpen(false)} aria-label="Close">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              className={`p-4 flex flex-col items-center text-center gap-2 text-[12px] ${
                darkMode ? 'bg-[#1b1e20]' : 'bg-[#fcfcfc]'
              }`}
            >
              <img src="/assets/kturtle/kturtle.png" alt="Kturtle" className="w-14 h-14 object-contain" />
              <div className="font-semibold text-[14px]">Kturtle 26.12</div>
              <div className={darkMode ? 'text-[#a3abb2]' : 'text-[#5a6066]'}>
                TurtleScript educational programming environment with local saved projects, SVG/PNG/HTML export, customizable shortcuts, and high-DPI pan/zoom canvas.
              </div>
            </div>
          </div>
        </div>
      )}

      {unsavedPrompt && (
        <div
          className="fixed inset-0 z-[9600] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            setUnsavedPrompt(null);
            afterSaveActionRef.current = null;
          }}
        >
          <div
            className={`w-full max-w-[360px] border rounded-[4px] shadow-xl overflow-hidden ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
                : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
              <span>Unsaved Changes — Kturtle</span>
              <button
                type="button"
                onClick={() => {
                  setUnsavedPrompt(null);
                  afterSaveActionRef.current = null;
                }}
                aria-label="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-3 text-[12.5px] leading-snug">
              The script <span className="font-semibold">{ensureTurtleFilename(filename)}</span> has
              unsaved changes. Do you want to save your changes first?
            </div>
            <div className="px-3 pb-3 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setUnsavedPrompt(null);
                  afterSaveActionRef.current = null;
                }}
                className={`px-3 py-1 text-[11.5px] border hover:border-[#3daee9] rounded-[2px] ${
                  darkMode ? 'bg-[#31363b] border-[#4f565e]' : 'bg-[#fcfcfc] border-[#bfc4c8]'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = unsavedPrompt.run;
                  setUnsavedPrompt(null);
                  next();
                }}
                className={`px-3 py-1 text-[11.5px] border rounded-[2px] ${
                  darkMode
                    ? 'bg-[#5c262b] border-[#7a3339] text-[#ffd4d8] hover:bg-[#6e2d33]'
                    : 'bg-[#f8d7da] border-[#e5b3b8] text-[#721c24] hover:bg-[#f1c4c9]'
                }`}
              >
                Don&apos;t Save
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = unsavedPrompt.run;
                  setUnsavedPrompt(null);
                  if (!activeProjectId && filename.trim().toLowerCase() === 'untitled') {
                    afterSaveActionRef.current = next;
                    setSaveAsOpen(true);
                  } else {
                    handleSaveInternal();
                    next();
                  }
                }}
                className="px-3.5 py-1 text-[11.5px] bg-[#3daee9] text-white rounded-[2px] hover:bg-[#31a0db]"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {messageDialog && (
        <div className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            className={`w-full max-w-[340px] border rounded-[4px] shadow-xl overflow-hidden ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
                : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
            }`}
          >
            <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-2.5 py-1 text-[11.5px] font-medium">
              Message — Kturtle
            </div>
            <div className="p-3 text-[12.5px] whitespace-pre-wrap">{messageDialog.text}</div>
            <div className="px-3 pb-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const done = messageDialog.resolve;
                  setMessageDialog(null);
                  done();
                }}
                className={`px-3.5 py-1 text-[11.5px] border hover:border-[#3daee9] rounded-[2px] ${
                  darkMode ? 'bg-[#31363b] border-[#4f565e]' : 'bg-[#fcfcfc] border-[#bfc4c8]'
                }`}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {askDialog && (
        <div className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div
            className={`w-full max-w-[340px] border rounded-[4px] shadow-xl overflow-hidden ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
                : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
            }`}
          >
            <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-2.5 py-1 text-[11.5px] font-medium">
              Input — Kturtle
            </div>
            <div className="p-3 flex flex-col gap-1.5">
              <label className="text-[12.5px]">{askDialog.prompt}</label>
              <input
                ref={askInputRef}
                type="text"
                value={askValue}
                autoFocus
                onChange={(e) => setAskValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const done = askDialog.resolve;
                    const val = askValue;
                    setAskDialog(null);
                    done(val);
                  }
                }}
                className={`px-2 py-1 text-[12.5px] border focus:border-[#3daee9] rounded-[2px] outline-none ${
                  darkMode
                    ? 'bg-[#1b1e20] border-[#454b52] text-[#eff0f1]'
                    : 'bg-white border-[#bfc4c8] text-[#232629]'
                }`}
              />
            </div>
            <div className="px-3 pb-2.5 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const done = askDialog.resolve;
                  setAskDialog(null);
                  done('');
                }}
                className={`px-3 py-1 text-[11.5px] border hover:border-[#3daee9] rounded-[2px] ${
                  darkMode ? 'bg-[#31363b] border-[#4f565e]' : 'bg-[#fcfcfc] border-[#bfc4c8]'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const done = askDialog.resolve;
                  const val = askValue;
                  setAskDialog(null);
                  done(val);
                }}
                className="px-3.5 py-1 text-[11.5px] bg-[#3daee9] text-white rounded-[2px] hover:bg-[#31a0db]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top-level fixed menu dropdown popover with mobile-safe drill-down submenus */}
      {openMenu && menuAnchor && (() => {
        const activeMenu = menus.find((m) => m.id === openMenu);
        if (!activeMenu) return null;
        const activeSubParent = activeSubmenuLabel
          ? activeMenu.items.find((i) => i.label === activeSubmenuLabel && i.submenu)
          : undefined;
        const itemsToRender = activeSubParent?.submenu || activeMenu.items;

        return (
          <div
            style={{ left: `${menuAnchor.left}px`, top: `${menuAnchor.top}px` }}
            onClick={(e) => e.stopPropagation()}
            className={`fixed min-w-[230px] max-w-[calc(100vw-8px)] max-h-[calc(100dvh-60px)] overflow-y-auto breeze-scroll backdrop-blur-md border shadow-[0_8px_24px_rgba(0,0,0,0.24)] rounded-[3px] py-0.5 z-[9200] ${popoverSurface}`}
          >
            {activeSubParent && (
              <button
                type="button"
                onClick={() => setActiveSubmenuLabel(null)}
                className={`w-full flex items-center gap-1 px-2 py-1.5 sm:py-1 text-[11.5px] font-medium border-b hover:bg-[#3daee9] hover:text-white transition-colors ${
                  darkMode ? 'border-[#3d4247] text-[#9bd6ff]' : 'border-[#e0e2e4] text-[#154c73]'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{activeSubParent.label}</span>
              </button>
            )}

            {itemsToRender.map((item, idx) =>
              item.sep ? (
                <div
                  key={idx}
                  className={`my-0.5 border-t ${darkMode ? 'border-[#3d4247]' : 'border-[#e0e2e4]'}`}
                />
              ) : item.submenu ? (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setActiveSubmenuLabel(item.label || null)}
                  className="w-full flex items-center justify-between gap-4 text-left px-2.5 py-1.5 sm:py-1 text-[12px] sm:text-[11.5px] hover:bg-[#3daee9] hover:text-white whitespace-nowrap transition-colors"
                >
                  <span>{item.label}</span>
                  <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                </button>
              ) : item.href ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    setOpenMenu(null);
                    setActiveSubmenuLabel(null);
                  }}
                  className="w-full flex items-center justify-between gap-4 px-2.5 py-1.5 sm:py-1 text-[12px] sm:text-[11.5px] hover:bg-[#3daee9] hover:text-white whitespace-nowrap transition-colors"
                >
                  <span>{item.label}</span>
                  <span className="text-[10px] opacity-70">↗</span>
                </a>
              ) : (
                <button
                  key={`${item.label}-${idx}`}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    item.action?.();
                    setOpenMenu(null);
                    setActiveSubmenuLabel(null);
                  }}
                  className={`w-full flex items-center justify-between gap-4 text-left px-2.5 py-1.5 sm:py-1 text-[12px] sm:text-[11.5px] whitespace-nowrap transition-colors ${
                    item.disabled
                      ? 'text-[#7f8c8d]/70 cursor-default'
                      : 'hover:bg-[#3daee9] hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.shortcut && (
                    <span className="text-[10px] kturtle-mono opacity-65">{item.shortcut}</span>
                  )}
                </button>
              )
            )}
          </div>
        );
      })()}

      {/* Top-level fixed Run speed dropdown popover */}
      {speedMenuOpen && speedMenuAnchor && (
        <div
          style={{ left: `${speedMenuAnchor.left}px`, top: `${speedMenuAnchor.top}px` }}
          onClick={(e) => e.stopPropagation()}
          className={`fixed min-w-[205px] max-w-[calc(100vw-8px)] backdrop-blur-md border shadow-[0_8px_24px_rgba(0,0,0,0.24)] rounded-[3px] py-0.5 z-[9200] ${popoverSurface}`}
        >
          {SPEED_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setSpeed(opt.id);
                setSpeedMenuOpen(false);
              }}
              className="w-full text-left px-2.5 py-1.5 sm:py-1 text-[12px] sm:text-[11.5px] hover:bg-[#3daee9] hover:text-white whitespace-nowrap"
            >
              {speed === opt.id ? '● ' : '   '}
              {opt.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
