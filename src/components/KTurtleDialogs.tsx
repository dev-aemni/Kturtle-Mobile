import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  FolderOpen,
  Home,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  checkNativeStorageAccess,
  getProjectRelPath,
  normalizeRelFolder,
  requestNativeStorageAccess,
  SavedProject,
  STORAGE_IMAGES_DIR,
  STORAGE_SCRIPTS_DIR,
} from '../kturtle/storage';
import {
  formatKeyEvent,
  SHORTCUT_ACTIONS,
  ShortcutActionId,
  ShortcutMap,
} from '../kturtle/shortcuts';
import {
  APP_FONT_MAX,
  APP_FONT_MIN,
  APP_FONT_PRESETS,
  EDITOR_FONT_OPTIONS,
  EditorFontFamily,
  fontScalePercent,
  getTheme,
  KTurtleTheme,
  resolveEditorFont,
  ThemeId,
  THEMES,
} from '../kturtle/themes';

interface ProjectsDialogProps {
  projects: SavedProject[];
  activeProjectId: string | null;
  onOpen: (proj: SavedProject) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onRefreshScripts?: () => void;
  onClose: () => void;
  darkMode?: boolean;
}

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const SavedProjectsDialog: React.FC<ProjectsDialogProps> = ({
  projects,
  activeProjectId,
  onOpen,
  onDelete,
  onRename,
  onRefreshScripts,
  onClose,
  darkMode = false,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [hasStorageAccess, setHasStorageAccess] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void checkNativeStorageAccess().then((val) => {
        if (active) setHasStorageAccess(val);
      });
      onRefreshScripts?.();
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [onRefreshScripts]);

  const handleGrantAccess = async () => {
    const granted = await requestNativeStorageAccess();
    if (granted) {
      setHasStorageAccess(true);
      onRefreshScripts?.();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[460px] max-h-[78vh] flex flex-col border rounded-[4px] shadow-xl overflow-hidden ${
          darkMode ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]' : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
          <span>Saved Projects</span>
          <button type="button" onClick={onClose} className="hover:text-white/75" aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          className={`px-3 py-1.5 border-b text-[10.5px] flex items-center justify-between gap-2 ${
            darkMode
              ? 'bg-[#232629] border-[#3d4247] text-[#b6bec4]'
              : 'bg-[#f4f6f8] border-[#d4d6d8] text-[#4d565d]'
          }`}
        >
          <div className="min-w-0 font-mono leading-snug">
            <div className="truncate">
              <span className={darkMode ? 'text-[#8e99a2]' : 'text-[#6c757d]'}>Scripts: </span>
              <span>{STORAGE_SCRIPTS_DIR}</span>
            </div>
            <div className="truncate">
              <span className={darkMode ? 'text-[#8e99a2]' : 'text-[#6c757d]'}>Images: </span>
              <span>{STORAGE_IMAGES_DIR}</span>
            </div>
          </div>
          {hasStorageAccess === false && (
            <button
              type="button"
              onClick={() => void handleGrantAccess()}
              className="shrink-0 px-2 py-1 text-[10.5px] font-medium rounded-[2px] bg-[#3daee9] text-white hover:bg-[#31a0db]"
            >
              Allow
            </button>
          )}
        </div>

        <div
          className={`flex-1 min-h-0 overflow-auto breeze-scroll divide-y ${
            darkMode ? 'bg-[#1b1e20] divide-[#2f3439]' : 'bg-[#fcfcfc] divide-[#eceeef]'
          }`}
        >
          {projects.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-[#7f8c8d]">
              No saved projects yet. Use File → Save to store your script in {STORAGE_SCRIPTS_DIR}.
            </div>
          ) : (
            projects.map((proj) => {
              const lineCount = proj.code.split('\n').length;
              const isActive = proj.id === activeProjectId;
              const isEditing = editingId === proj.id;

              return (
                <div
                  key={proj.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-[12px] ${
                    isActive
                      ? darkMode
                        ? 'bg-[#1c3d57]'
                        : 'bg-[#e3f2fd]/70'
                      : darkMode
                      ? 'hover:bg-[#23272b]'
                      : 'hover:bg-[#f4f6f8]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <input
                        type="text"
                        value={draftName}
                        autoFocus
                        onChange={(e) => setDraftName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            onRename(proj.id, draftName);
                            setEditingId(null);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        onBlur={() => {
                          onRename(proj.id, draftName);
                          setEditingId(null);
                        }}
                        className={`w-full px-1.5 py-0.5 text-[12px] border border-[#3daee9] rounded-[2px] outline-none ${
                          darkMode ? 'bg-[#2a2e32] text-[#eff0f1]' : 'bg-white text-[#232629]'
                        }`}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpen(proj)}
                        className={`w-full text-left truncate font-medium ${
                          darkMode ? 'text-[#eff0f1] hover:text-[#6cb6ff]' : 'text-[#232629] hover:text-[#154c73]'
                        }`}
                      >
                        {proj.name}
                      </button>
                    )}
                    <div className="text-[10.5px] text-[#7f8c8d] tabular-nums">
                      {lineCount} lines · {formatDate(proj.updatedAt)}
                    </div>
                    <div className="text-[10px] font-mono text-[#7f8c8d] truncate">
                      {STORAGE_SCRIPTS_DIR}/{getProjectRelPath(proj)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpen(proj)}
                      className={`min-h-[26px] px-2 py-0.5 flex items-center gap-1 rounded-[2px] text-[11px] ${
                        darkMode
                          ? 'bg-[#1c4b6e] hover:bg-[#235c86] text-[#c7e6ff]'
                          : 'bg-[#e3f2fd] hover:bg-[#cfe8fa] text-[#154c73]'
                      }`}
                      title="Open project"
                      aria-label={`Open ${proj.name}`}
                    >
                      <FolderOpen className="w-3 h-3" />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(proj.id);
                        setDraftName(proj.name);
                      }}
                      className={`min-h-[26px] min-w-[26px] flex items-center justify-center rounded-[2px] hover:bg-[#3daee9]/20 ${
                        darkMode ? 'text-[#b6bec4]' : 'text-[#4d565d]'
                      }`}
                      title="Rename"
                      aria-label={`Rename ${proj.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(proj.id)}
                      className={`min-h-[26px] min-w-[26px] flex items-center justify-center rounded-[2px] ${
                        darkMode
                          ? 'hover:bg-[#5c262b] text-[#ff8f98]'
                          : 'hover:bg-[#f8d7da] text-[#a80000]'
                      }`}
                      title="Delete"
                      aria-label={`Delete ${proj.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface SaveAsDialogProps {
  initialName: string;
  folder?: string;
  onSave: (name: string) => void;
  onClose: () => void;
  darkMode?: boolean;
}

export const SaveAsDialog: React.FC<SaveAsDialogProps> = ({
  initialName,
  folder,
  onSave,
  onClose,
  darkMode = false,
}) => {
  const [name, setName] = useState(initialName);
  const normFolder = normalizeRelFolder(folder);

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[330px] border rounded-[4px] shadow-xl overflow-hidden ${
          darkMode ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]' : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium">
          Save Project
        </div>
        <div className="p-3 flex flex-col gap-1.5">
          <label className="text-[12px]">Project name</label>
          <input
            type="text"
            value={name}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && name.trim()) onSave(name.trim());
              if (e.key === 'Escape') onClose();
            }}
            className={`px-2 py-1 text-[12.5px] border focus:border-[#3daee9] rounded-[2px] outline-none ${
              darkMode
                ? 'bg-[#1b1e20] border-[#454b52] text-[#eff0f1]'
                : 'bg-white border-[#bfc4c8] text-[#232629]'
            }`}
          />
          <div className="text-[10px] font-mono text-[#7f8c8d] truncate">
            {STORAGE_SCRIPTS_DIR}/
            {getProjectRelPath({ name: name.trim() || 'untitled', folder: normFolder })}
          </div>
        </div>
        <div className="px-3 pb-2.5 flex justify-end gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className={`px-3 py-1 text-[11.5px] border hover:border-[#3daee9] rounded-[2px] ${
              darkMode ? 'bg-[#31363b] border-[#4f565e]' : 'bg-[#fcfcfc] border-[#bfc4c8]'
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => name.trim() && onSave(name.trim())}
            className="px-3.5 py-1 text-[11.5px] bg-[#3daee9] text-white rounded-[2px] hover:bg-[#31a0db]"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

interface DirectionChooserProps {
  onInsert: (snippet: string) => void;
  onClose: () => void;
  darkMode?: boolean;
}

export const DirectionChooserDialog: React.FC<DirectionChooserProps> = ({
  onInsert,
  onClose,
  darkMode = false,
}) => {
  const [angle, setAngle] = useState(0);
  const [cmdType, setCmdType] = useState<'direction' | 'turnright' | 'turnleft'>('direction');

  const rad = ((angle - 90) * Math.PI) / 180;
  const x2 = 60 + Math.cos(rad) * 44;
  const y2 = 60 + Math.sin(rad) * 44;

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[300px] border rounded-[4px] shadow-xl overflow-hidden ${
          darkMode ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]' : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
          <span>Direction Chooser</span>
          <button type="button" onClick={onClose} aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div
          className={`p-3 flex flex-col items-center gap-2.5 ${
            darkMode ? 'bg-[#1b1e20]' : 'bg-[#fcfcfc]'
          }`}
        >
          <svg width="120" height="120" viewBox="0 0 120 120">
            <circle
              cx="60"
              cy="60"
              r="48"
              fill={darkMode ? '#2a2e32' : '#eff0f1'}
              stroke={darkMode ? '#656c73' : '#9aa0a6'}
              strokeWidth="1.5"
            />
            <text x="60" y="10" textAnchor="middle" fontSize="9" fill={darkMode ? '#b6bec4' : '#4d565d'}>
              0°
            </text>
            <text x="113" y="63" textAnchor="middle" fontSize="9" fill={darkMode ? '#b6bec4' : '#4d565d'}>
              90°
            </text>
            <text x="60" y="117" textAnchor="middle" fontSize="9" fill={darkMode ? '#b6bec4' : '#4d565d'}>
              180°
            </text>
            <text x="8" y="63" textAnchor="middle" fontSize="9" fill={darkMode ? '#b6bec4' : '#4d565d'}>
              270°
            </text>
            <line
              x1="60"
              y1="60"
              x2={x2}
              y2={y2}
              stroke={darkMode ? '#3daee9' : '#154c73'}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="60" cy="60" r="3.5" fill={darkMode ? '#3daee9' : '#154c73'} />
          </svg>

          <input
            type="range"
            min={0}
            max={359}
            value={angle}
            onChange={(e) => setAngle(Number(e.target.value))}
            className="w-full accent-[#3daee9]"
          />

          <div className="flex items-center gap-2 w-full text-[12px]">
            <select
              value={cmdType}
              onChange={(e) => setCmdType(e.target.value as typeof cmdType)}
              className={`flex-1 px-1.5 py-1 border rounded-[2px] outline-none ${
                darkMode
                  ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
                  : 'bg-white border-[#bfc4c8] text-[#232629]'
              }`}
            >
              <option value="direction">direction</option>
              <option value="turnright">turnright</option>
              <option value="turnleft">turnleft</option>
            </select>
            <span className="kturtle-mono font-medium w-[44px] text-right">{angle}°</span>
          </div>

          <div className="flex justify-end gap-1.5 w-full pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1 text-[11.5px] border rounded-[2px] ${
                darkMode ? 'bg-[#31363b] border-[#4f565e]' : 'bg-[#eff0f1] border-[#bfc4c8]'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onInsert(`${cmdType} ${angle}`);
                onClose();
              }}
              className="px-3 py-1 text-[11.5px] bg-[#3daee9] text-white rounded-[2px] hover:bg-[#31a0db]"
            >
              Insert
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ColorPickerDialogProps {
  onInsert: (snippet: string) => void;
  onClose: () => void;
  darkMode?: boolean;
}

export const ColorPickerDialog: React.FC<ColorPickerDialogProps> = ({
  onInsert,
  onClose,
  darkMode = false,
}) => {
  const [hex, setHex] = useState('#3daee9');
  const [target, setTarget] = useState<'pencolor' | 'canvascolor' | 'rgb'>('pencolor');

  const r = parseInt(hex.slice(1, 3), 16) || 0;
  const g = parseInt(hex.slice(3, 5), 16) || 0;
  const b = parseInt(hex.slice(5, 7), 16) || 0;

  const snippet = target === 'rgb' ? `${r}, ${g}, ${b}` : `${target} ${r}, ${g}, ${b}`;

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[300px] border rounded-[4px] shadow-xl overflow-hidden ${
          darkMode ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]' : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
          <span>Color Picker</span>
          <button type="button" onClick={onClose} aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div
          className={`p-3 flex flex-col gap-2.5 text-[12px] ${
            darkMode ? 'bg-[#1b1e20]' : 'bg-[#fcfcfc]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <input
              type="color"
              value={hex}
              onChange={(e) => setHex(e.target.value)}
              className="w-12 h-9 border border-[#bfc4c8] rounded-[2px] p-0 bg-transparent cursor-pointer"
            />
            <div className="kturtle-mono text-[11.5px]">
              RGB: {r}, {g}, {b}
            </div>
          </div>

          <select
            value={target}
            onChange={(e) => setTarget(e.target.value as typeof target)}
            className={`px-1.5 py-1 border rounded-[2px] outline-none ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
                : 'bg-white border-[#bfc4c8] text-[#232629]'
            }`}
          >
            <option value="pencolor">pencolor r, g, b</option>
            <option value="canvascolor">canvascolor r, g, b</option>
            <option value="rgb">r, g, b only</option>
          </select>

          <div
            className={`px-2 py-1 rounded-[2px] kturtle-mono text-[11.5px] ${
              darkMode ? 'bg-[#2a2e32]' : 'bg-[#eff0f1]'
            }`}
          >
            {snippet}
          </div>

          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1 text-[11.5px] border rounded-[2px] ${
                darkMode ? 'bg-[#31363b] border-[#4f565e]' : 'bg-[#eff0f1] border-[#bfc4c8]'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onInsert(snippet);
                onClose();
              }}
              className="px-3 py-1 text-[11.5px] bg-[#3daee9] text-white rounded-[2px] hover:bg-[#31a0db]"
            >
              Insert
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const COMMAND_DOCS: Record<string, string> = {
  forward: 'forward N (fw) — Move turtle forward N pixels.',
  fw: 'forward N (fw) — Move turtle forward N pixels.',
  backward: 'backward N (bw) — Move turtle backward N pixels.',
  bw: 'backward N (bw) — Move turtle backward N pixels.',
  turnleft: 'turnleft D (tl) — Rotate turtle counter-clockwise by D degrees.',
  tl: 'turnleft D (tl) — Rotate turtle counter-clockwise by D degrees.',
  turnright: 'turnright D (tr) — Rotate turtle clockwise by D degrees.',
  tr: 'turnright D (tr) — Rotate turtle clockwise by D degrees.',
  direction: 'direction D (dir) — Face absolute heading D (0° is up/north).',
  dir: 'direction D (dir) — Face absolute heading D (0° is up/north).',
  getdirection: 'getdirection — Return current turtle heading in degrees.',
  center: 'center — Move turtle to the center of the canvas.',
  go: 'go X, Y — Jump turtle to coordinates (X, Y).',
  gox: 'gox X (gx) — Move turtle horizontally to X.',
  gx: 'gox X (gx) — Move turtle horizontally to X.',
  goy: 'goy Y (gy) — Move turtle vertically to Y.',
  gy: 'goy Y (gy) — Move turtle vertically to Y.',
  getx: 'getx — Return turtle X coordinate.',
  gety: 'gety — Return turtle Y coordinate.',
  penup: 'penup (pu) — Lift the pen so movement does not draw.',
  pu: 'penup (pu) — Lift the pen so movement does not draw.',
  pendown: 'pendown (pd) — Lower the pen to draw while moving.',
  pd: 'pendown (pd) — Lower the pen to draw while moving.',
  penwidth: 'penwidth N (pw) — Set pen stroke width to N pixels.',
  pw: 'penwidth N (pw) — Set pen stroke width to N pixels.',
  pencolor: 'pencolor R, G, B (pc) — Set pen RGB color (0–255).',
  pc: 'pencolor R, G, B (pc) — Set pen RGB color (0–255).',
  canvascolor: 'canvascolor R, G, B (cc) — Fill canvas background color.',
  cc: 'canvascolor R, G, B (cc) — Fill canvas background color.',
  canvassize: 'canvassize W, H (cs) — Resize canvas in pixels.',
  cs: 'canvassize W, H (cs) — Resize canvas in pixels.',
  clear: 'clear — Erase drawings without moving the turtle.',
  reset: 'reset — Clear canvas and reset turtle, pen, and colors.',
  spriteshow: 'spriteshow (ss) — Show the turtle icon on canvas.',
  ss: 'spriteshow (ss) — Show the turtle icon on canvas.',
  spritehide: 'spritehide (sh) — Hide the turtle icon on canvas.',
  sh: 'spritehide (sh) — Hide the turtle icon on canvas.',
  print: 'print "text" — Draw text at the turtle position.',
  fontsize: 'fontsize N — Set font size for print command.',
  rectangle: 'rectangle W, H — Draw a rectangle of width W and height H.',
  ellipse: 'ellipse W, H — Draw an ellipse inside width W and height H.',
  polygon: 'polygon sides, radius[, angle[, spokeRatio]] — Draw a regular polygon or star.',
  triangle: 'triangle A, B, C[, angle] — Draw a triangle with side lengths A, B, C.',
  repeat: 'repeat N { ... } — Execute block N times.',
  while: 'while cond { ... } — Repeat block while condition is true.',
  for: 'for $i = start to end [step s] { ... } — Loop variable over numeric range.',
  if: 'if cond { ... } [else { ... }] — Conditional branching.',
  else: 'else { ... } — Alternative branch when if condition is false.',
  learn: 'learn name $arg1, ... { ... } — Define a reusable command/function.',
  return: 'return value — Return a value from inside a learn block.',
  break: 'break — Exit the current loop early.',
  exit: 'exit — Stop script execution immediately.',
  wait: 'wait S — Pause execution for S seconds.',
  assert: 'assert cond — Raise an error if condition is false.',
  message: 'message "text" — Show a popup message dialog.',
  ask: 'ask "prompt" — Prompt user for text input and return it.',
  round: 'round X — Round number to nearest integer.',
  random: 'random A, B — Return random number between A and B.',
  mod: 'mod A, B — Return remainder of A divided by B.',
  sqrt: 'sqrt X — Square root of X.',
  exp: 'exp X — e raised to the power X.',
  pi: 'pi — Mathematical constant π (3.14159…).',
  sin: 'sin D — Sine of angle D (degrees).',
  cos: 'cos D — Cosine of angle D (degrees).',
  tan: 'tan D — Tangent of angle D (degrees).',
  arcsin: 'arcsin X — Inverse sine in degrees.',
  arccos: 'arccos X — Inverse cosine in degrees.',
  arctan: 'arctan X — Inverse tangent in degrees.',
};

export const HelpReferenceDialog: React.FC<{
  onClose: () => void;
  onOpenHandbook?: (page?: string) => void;
  highlightTerm?: string | null;
  darkMode?: boolean;
}> = ({ onClose, onOpenHandbook, highlightTerm, darkMode = false }) => {
  const matchedDoc = highlightTerm
    ? COMMAND_DOCS[highlightTerm.toLowerCase()]
    : undefined;

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[460px] max-h-[82vh] flex flex-col border rounded-[4px] shadow-xl overflow-hidden ${
          darkMode ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]' : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
          <span>
            {highlightTerm ? `Help on: ${highlightTerm}` : 'TurtleScript 26.12 Reference'}
          </span>
          <button type="button" onClick={onClose} aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div
          className={`p-3 overflow-auto breeze-scroll text-[11.5px] kturtle-mono space-y-2.5 ${
            darkMode ? 'bg-[#1b1e20] text-[#eff0f1]' : 'bg-[#fcfcfc] text-[#232629]'
          }`}
        >
          {highlightTerm && (
            <div
              className={`p-2 rounded-[3px] border font-sans text-[12px] ${
                matchedDoc
                  ? darkMode
                    ? 'bg-[#1c3d57] border-[#3daee9]/50 text-[#d4edff]'
                    : 'bg-[#e3f2fd] border-[#9cc9ea] text-[#154c73]'
                  : darkMode
                  ? 'bg-[#2a2e32] border-[#454b52] text-[#b6bec4]'
                  : 'bg-[#f4f6f8] border-[#d4d6d8] text-[#4d565d]'
              }`}
            >
              {matchedDoc
                ? matchedDoc
                : `No built-in entry found for "${highlightTerm}". Browse the full reference below or open the official KDE guide.`}
            </div>
          )}

          <div>
            <div
              className={`font-sans font-semibold mb-0.5 ${
                darkMode ? 'text-[#9cb1c4]' : 'text-[#4d565d]'
              }`}
            >
              Movement & Position
            </div>
            forward/fw N · backward/bw N · turnleft/tl D · turnright/tr D · direction/dir D · getdirection · center · go X, Y · gox/gx X · goy/gy Y · getx · gety
          </div>
          <div>
            <div
              className={`font-sans font-semibold mb-0.5 ${
                darkMode ? 'text-[#9cb1c4]' : 'text-[#4d565d]'
              }`}
            >
              Shapes (Kturtle 26.12)
            </div>
            rectangle W, H · ellipse W, H · polygon sides, R[, angle[, spoke]] · triangle A, B, C[, angle]
          </div>
          <div>
            <div
              className={`font-sans font-semibold mb-0.5 ${
                darkMode ? 'text-[#9cb1c4]' : 'text-[#4d565d]'
              }`}
            >
              Pen, Text & Canvas
            </div>
            penup/pu · pendown/pd · penwidth/pw N · pencolor/pc R,G,B · canvascolor/cc R,G,B · canvassize/cs W,H · clear · reset · spriteshow/ss · spritehide/sh · print "hi" · fontsize N
          </div>
          <div>
            <div
              className={`font-sans font-semibold mb-0.5 ${
                darkMode ? 'text-[#9cb1c4]' : 'text-[#4d565d]'
              }`}
            >
              Control & Functions
            </div>
            repeat N &#123; ... &#125; · while cond &#123; ... &#125; · for $x = 1 to 10 step 1 &#123; ... &#125; · if cond &#123; ... &#125; else &#123; ... &#125; · learn name $a &#123; return $a &#125; · break · exit · wait S · assert cond
          </div>
          <div>
            <div
              className={`font-sans font-semibold mb-0.5 ${
                darkMode ? 'text-[#9cb1c4]' : 'text-[#4d565d]'
              }`}
            >
              Math, Operators & Dialogs
            </div>
            + - * / ^ ** == != &lt; &gt; &lt;= &gt;= and or not · round · random A, B · mod A, B · sqrt · exp · pi · sin · cos · tan · arcsin · arccos · arctan · message "ok" · ask "name?"
          </div>

          <div
            className={`pt-2 border-t font-sans flex flex-wrap items-center justify-between gap-2 ${
              darkMode ? 'border-[#3d4247]' : 'border-[#e0e2e4]'
            }`}
          >
            {onOpenHandbook && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenHandbook('commands.html');
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] border text-[11.5px] font-medium ${
                  darkMode
                    ? 'bg-[#1c3d57] border-[#3daee9]/50 text-[#d4edff] hover:bg-[#234d6d]'
                    : 'bg-[#e3f2fd] border-[#9cc9ea] text-[#154c73] hover:bg-[#d2e9fa]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Open Offline Handbook</span>
              </button>
            )}
            <a
              href="https://docs.kde.org/stable_kf6/en/kturtle/kturtle/"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 hover:underline font-medium ${
                darkMode ? 'text-[#6cb6ff]' : 'text-[#154c73]'
              }`}
            >
              <span>Online KDE Guide</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ConfigureShortcutsDialogProps {
  shortcuts: ShortcutMap;
  onChange: (actionId: ShortcutActionId, binding: string) => void;
  onResetAll: () => void;
  onClose: () => void;
  darkMode?: boolean;
}

export const ConfigureShortcutsDialog: React.FC<ConfigureShortcutsDialogProps> = ({
  shortcuts,
  onChange,
  onResetAll,
  onClose,
  darkMode = false,
}) => {
  const [search, setSearch] = useState('');
  const [capturingId, setCapturingId] = useState<ShortcutActionId | null>(null);
  const [conflictNote, setConflictNote] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, typeof SHORTCUT_ACTIONS>();
    for (const act of SHORTCUT_ACTIONS) {
      if (
        q &&
        !act.label.toLowerCase().includes(q) &&
        !act.category.toLowerCase().includes(q) &&
        !(shortcuts[act.id] || '').toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = map.get(act.category) || [];
      list.push(act);
      map.set(act.category, list);
    }
    return Array.from(map.entries());
  }, [search, shortcuts]);

  const handleCaptureKey = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    actionId: ShortcutActionId
  ) => {
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      setCapturingId(null);
      return;
    }

    const formatted = formatKeyEvent(e.nativeEvent);
    if (!formatted) return;

    const existing = SHORTCUT_ACTIONS.find(
      (a) => a.id !== actionId && (shortcuts[a.id] || '').toLowerCase() === formatted.toLowerCase()
    );
    if (existing) {
      onChange(existing.id, '');
      setConflictNote(`Reassigned ${formatted} from "${existing.label}".`);
    } else {
      setConflictNote(null);
    }

    onChange(actionId, formatted);
    setCapturingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3"
      onClick={() => {
        setCapturingId(null);
        onClose();
      }}
    >
      <div
        className={`w-full max-w-[490px] max-h-[84vh] flex flex-col border rounded-[4px] shadow-xl overflow-hidden ${
          darkMode ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]' : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
          <span>Configure Keyboard Shortcuts</span>
          <button type="button" onClick={onClose} aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          className={`px-3 py-2 border-b flex items-center gap-2 ${
            darkMode ? 'bg-[#232629] border-[#3d4247]' : 'bg-[#eff0f1] border-[#d4d6d8]'
          }`}
        >
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter actions or keys..."
            className={`flex-1 h-[24px] px-2 text-[11.5px] border focus:border-[#3daee9] rounded-[2px] outline-none ${
              darkMode
                ? 'bg-[#1b1e20] border-[#454b52] text-[#eff0f1]'
                : 'bg-white border-[#bfc4c8] text-[#232629]'
            }`}
          />
          <button
            type="button"
            onClick={() => {
              onResetAll();
              setConflictNote('All shortcuts restored to defaults.');
              setCapturingId(null);
            }}
            className={`h-[24px] px-2 text-[11px] border rounded-[2px] whitespace-nowrap hover:border-[#3daee9] ${
              darkMode ? 'bg-[#31363b] border-[#4f565e]' : 'bg-[#fcfcfc] border-[#bfc4c8]'
            }`}
          >
            Defaults
          </button>
        </div>

        {conflictNote && (
          <div
            className={`px-3 py-1 text-[11px] border-b ${
              darkMode
                ? 'bg-[#1c3d57] border-[#3daee9]/40 text-[#c7e6ff]'
                : 'bg-[#e3f2fd] border-[#9cc9ea] text-[#154c73]'
            }`}
          >
            {conflictNote}
          </div>
        )}

        <div
          className={`flex-1 min-h-0 overflow-auto breeze-scroll p-2 space-y-2.5 text-[11.5px] ${
            darkMode ? 'bg-[#1b1e20]' : 'bg-[#fcfcfc]'
          }`}
        >
          {grouped.map(([category, items]) => (
            <div key={category}>
              <div
                className={`text-[10.5px] font-semibold uppercase tracking-wide px-1.5 pb-1 ${
                  darkMode ? 'text-[#9cb1c4]' : 'text-[#5a6066]'
                }`}
              >
                {category}
              </div>
              <div
                className={`divide-y border rounded-[2px] ${
                  darkMode
                    ? 'divide-[#2f3439] border-[#3d4247]'
                    : 'divide-[#eceeef] border-[#e0e2e4]'
                }`}
              >
                {items.map((act) => {
                  const binding = shortcuts[act.id] || '';
                  const isCapturing = capturingId === act.id;
                  const isDefault = binding === act.defaultBinding;

                  return (
                    <div
                      key={act.id}
                      className={`flex items-center justify-between gap-2 px-2 py-1.5 ${
                        darkMode ? 'hover:bg-[#23272b]' : 'hover:bg-[#f4f6f8]'
                      }`}
                    >
                      <span className="truncate">{act.label}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCapturingId(isCapturing ? null : act.id)}
                          onKeyDown={(e) => isCapturing && handleCaptureKey(e, act.id)}
                          onBlur={() => isCapturing && setCapturingId(null)}
                          className={`min-w-[92px] h-[23px] px-2 text-[10.5px] kturtle-mono rounded-[2px] border text-center transition-colors ${
                            isCapturing
                              ? 'bg-[#3daee9] border-[#2589bd] text-white'
                              : darkMode
                              ? 'bg-[#2a2e32] border-[#4f565e] text-[#eff0f1] hover:border-[#3daee9]'
                              : 'bg-white border-[#bfc4c8] text-[#232629] hover:border-[#3daee9]'
                          }`}
                          title="Click and press a new key combination (Esc to cancel)"
                        >
                          {isCapturing ? 'Press key...' : binding || 'None'}
                        </button>
                        {binding && (
                          <button
                            type="button"
                            onClick={() => onChange(act.id, '')}
                            className={`h-[23px] w-[22px] flex items-center justify-center rounded-[2px] hover:bg-[#3daee9]/20 ${
                              darkMode ? 'text-[#b6bec4]' : 'text-[#5a6066]'
                            }`}
                            title="Clear shortcut"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isDefault}
                          onClick={() => {
                            onChange(act.id, act.defaultBinding);
                            setConflictNote(null);
                          }}
                          className={`h-[23px] w-[22px] flex items-center justify-center rounded-[2px] hover:bg-[#3daee9]/20 disabled:opacity-30 ${
                            darkMode ? 'text-[#b6bec4]' : 'text-[#5a6066]'
                          }`}
                          title={`Reset to default (${act.defaultBinding})`}
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div
          className={`px-3 py-2 border-t flex items-center justify-between text-[11px] ${
            darkMode ? 'bg-[#2a2e32] border-[#3d4247] text-[#a3abb2]' : 'bg-[#eff0f1] border-[#d4d6d8] text-[#5a6066]'
          }`}
        >
          <span className="truncate">Tap any binding and press a key combo</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-[#3daee9] text-white rounded-[2px] hover:bg-[#31a0db] shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

interface EditorSettingsDialogProps {
  themeId: ThemeId;
  fontSize: number;
  lineSpacing: number;
  tabSize: 2 | 4;
  fontFamily: EditorFontFamily;
  onThemeChange: (id: ThemeId) => void;
  onFontSizeChange: (size: number) => void;
  onLineSpacingChange: (spacing: number) => void;
  onTabSizeChange: (tab: 2 | 4) => void;
  onFontFamilyChange: (family: EditorFontFamily) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export const EditorSettingsDialog: React.FC<EditorSettingsDialogProps> = ({
  themeId,
  fontSize,
  lineSpacing,
  tabSize,
  fontFamily,
  onThemeChange,
  onFontSizeChange,
  onLineSpacingChange,
  onTabSizeChange,
  onFontFamilyChange,
  onResetDefaults,
  onClose,
}) => {
  const t: KTurtleTheme = getTheme(themeId);
  const previewLineH = Math.max(14, Math.round(fontSize * lineSpacing));

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/40 backdrop-blur-[2px] flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] max-h-[86vh] flex flex-col border rounded-[4px] shadow-xl overflow-hidden"
        style={{
          backgroundColor: t.barBg,
          borderColor: t.border,
          color: t.text,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-b from-[#3b4650]/95 to-[#2b343d]/95 text-white px-3 py-1.5 text-[12px] font-medium flex items-center justify-between">
          <span>Editor &amp; Theme Settings</span>
          <button type="button" onClick={onClose} className="hover:text-white/75" aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          className="flex-1 min-h-0 overflow-auto breeze-scroll p-3 space-y-3 text-[11.5px]"
          style={{ backgroundColor: t.editorBg }}
        >
          {/* Theme Picker */}
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: t.mutedText }}>
              Color Theme
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {THEMES.map((opt) => {
                const active = opt.id === themeId;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onThemeChange(opt.id)}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[3px] border text-left transition-colors"
                    style={{
                      backgroundColor: active ? t.accentSoft : t.barBg,
                      borderColor: active ? t.accent : t.border,
                      color: active ? (t.isDark ? t.text : t.accentText) : t.text,
                    }}
                  >
                    <span className="truncate font-medium text-[11px]">{opt.label}</span>
                    <span className="flex items-center gap-0.5 shrink-0">
                      {opt.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-2.5 h-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Size / App Zoom Scale */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: t.mutedText }}>
                Font Size &amp; App Scale
              </span>
              <span className="kturtle-mono font-semibold text-[11px]">
                {fontSize}px · {fontScalePercent(fontSize)}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onFontSizeChange(Math.max(APP_FONT_MIN, fontSize - 1))}
                className="min-w-[28px] min-h-[28px] rounded-[2px] border font-semibold text-[14px] flex items-center justify-center"
                style={{ backgroundColor: t.buttonBg, borderColor: t.border, color: t.text }}
                aria-label="Decrease font size"
              >
                -
              </button>
              <input
                type="range"
                min={APP_FONT_MIN}
                max={APP_FONT_MAX}
                step={1}
                value={fontSize}
                onChange={(e) => onFontSizeChange(Number(e.target.value))}
                className="flex-1"
                style={{ accentColor: t.accent }}
              />
              <button
                type="button"
                onClick={() => onFontSizeChange(Math.min(APP_FONT_MAX, fontSize + 1))}
                className="min-w-[28px] min-h-[28px] rounded-[2px] border font-semibold text-[14px] flex items-center justify-center"
                style={{ backgroundColor: t.buttonBg, borderColor: t.border, color: t.text }}
                aria-label="Increase font size"
              >
                +
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
              {APP_FONT_PRESETS.map((preset) => {
                const active = fontSize === preset.size;
                return (
                  <button
                    key={preset.size}
                    type="button"
                    onClick={() => onFontSizeChange(preset.size)}
                    className="px-1.5 py-1 rounded-[2px] border text-[10.5px] leading-tight text-center transition-colors"
                    style={{
                      backgroundColor: active ? t.accentSoft : t.barBg,
                      borderColor: active ? t.accent : t.border,
                      color: active ? (t.isDark ? t.text : t.accentText) : t.text,
                    }}
                  >
                    <div className="font-semibold kturtle-mono">{preset.size}px</div>
                    <div className="opacity-75 text-[10px]">{preset.label}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] leading-snug" style={{ color: t.mutedText }}>
              Acts as the app zoom scale across menus, editor, dialogs, assistant, and offline handbook.
            </p>
          </div>

          {/* Font Family */}
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: t.mutedText }}>
              Font Family
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {EDITOR_FONT_OPTIONS.map((opt) => {
                const active = opt.id === fontFamily;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onFontFamilyChange(opt.id)}
                    className="px-2 py-1.5 rounded-[3px] border text-[11px] truncate"
                    style={{
                      backgroundColor: active ? t.accentSoft : t.barBg,
                      borderColor: active ? t.accent : t.border,
                      color: active ? (t.isDark ? t.text : t.accentText) : t.text,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Line Spacing & Tab Size */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: t.mutedText }}>
                Line Spacing
              </div>
              <div className="flex gap-1">
                {[
                  { val: 1.35, label: 'Tight' },
                  { val: 1.5, label: 'Normal' },
                  { val: 1.7, label: 'Roomy' },
                ].map((opt) => {
                  const active = Math.abs(lineSpacing - opt.val) < 0.05;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => onLineSpacingChange(opt.val)}
                      className="flex-1 py-1 rounded-[2px] border text-[10.5px]"
                      style={{
                        backgroundColor: active ? t.accentSoft : t.barBg,
                        borderColor: active ? t.accent : t.border,
                        color: active ? (t.isDark ? t.text : t.accentText) : t.text,
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: t.mutedText }}>
                Tab Width
              </div>
              <div className="flex gap-1">
                {([2, 4] as const).map((sz) => {
                  const active = tabSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onTabSizeChange(sz)}
                      className="flex-1 py-1 rounded-[2px] border text-[10.5px]"
                      style={{
                        backgroundColor: active ? t.accentSoft : t.barBg,
                        borderColor: active ? t.accent : t.border,
                        color: active ? (t.isDark ? t.text : t.accentText) : t.text,
                      }}
                    >
                      {sz} spaces
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="space-y-1">
            <div className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: t.mutedText }}>
              Preview
            </div>
            <div
              className="border rounded-[3px] px-2.5 py-2 overflow-x-auto"
              style={{
                backgroundColor: t.editorBg,
                borderColor: t.border,
                fontFamily: resolveEditorFont(fontFamily),
                fontSize: `${fontSize}px`,
                lineHeight: `${previewLineH}px`,
              }}
            >
              <div>
                <span style={{ color: t.tokens.comment }}># Kturtle preview</span>
              </div>
              <div>
                <span style={{ color: t.tokens.command }}>reset</span>
              </div>
              <div>
                <span style={{ color: t.tokens.keyword }}>repeat</span>{' '}
                <span style={{ color: t.tokens.number }}>4</span>{' '}
                <span style={{ color: t.tokens.brace }}>{'{'}</span>
              </div>
              <div>
                {' '.repeat(tabSize)}
                <span style={{ color: t.tokens.command }}>forward</span>{' '}
                <span style={{ color: t.tokens.number }}>80</span>
              </div>
              <div>
                {' '.repeat(tabSize)}
                <span style={{ color: t.tokens.command }}>turnright</span>{' '}
                <span style={{ color: t.tokens.number }}>90</span>
              </div>
              <div>
                <span style={{ color: t.tokens.brace }}>{'}'}</span>
              </div>
            </div>
          </div>
        </div>

        <div
          className="px-3 py-2 border-t flex items-center justify-between text-[11px]"
          style={{ backgroundColor: t.barBg, borderColor: t.barBorder }}
        >
          <button
            type="button"
            onClick={onResetDefaults}
            className="px-2.5 py-1 rounded-[2px] border"
            style={{ backgroundColor: t.buttonBg, borderColor: t.border, color: t.text }}
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1 rounded-[2px] text-white font-medium"
            style={{ backgroundColor: t.accent }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

const HANDBOOK_BASE = '/assets/kturtle-docs/';
const HANDBOOK_ONLINE_URL = 'https://docs.kde.org/stable_kf6/en/kturtle/kturtle/';
const HANDBOOK_SECTIONS = [
  { label: 'Contents', page: 'index.html' },
  { label: 'Start', page: 'getting-started.html' },
  { label: 'Commands', page: 'commands.html' },
  { label: 'Reference', page: 'reference.html' },
  { label: 'Control', page: 'controlling-execution.html' },
  { label: 'Learn', page: 'learn.html' },
  { label: 'Index', page: 'command-index.html' },
] as const;

export const OfflineHandbookDialog: React.FC<{
  initialPage?: string;
  fontScale?: number;
  onClose: () => void;
  darkMode?: boolean;
}> = ({ initialPage = 'index.html', fontScale = 1, onClose, darkMode = false }) => {
  const safeInitial = initialPage.replace(/^\/+/, '') || 'index.html';
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeSrc, setIframeSrc] = useState(`${HANDBOOK_BASE}${safeInitial}`);
  const [nav, setNav] = useState<{ stack: string[]; index: number }>({
    stack: [safeInitial],
    index: 0,
  });
  const navigatingRef = useRef(false);

  const currentPage = nav.stack[nav.index] || safeInitial;
  const activeBaseFile = currentPage.split('#')[0].split('?')[0];

  const navigateTo = (page: string) => {
    const clean = page.replace(/^\/+/, '') || 'index.html';
    navigatingRef.current = true;
    setNav((prev) => {
      const next = prev.stack.slice(0, prev.index + 1);
      if (next[next.length - 1] !== clean) {
        next.push(clean);
      }
      return { stack: next, index: next.length - 1 };
    });
    setIframeSrc(`${HANDBOOK_BASE}${clean}`);
  };

  const handleBack = () => {
    if (nav.index <= 0) return;
    const targetIdx = nav.index - 1;
    navigatingRef.current = true;
    setNav((prev) => ({ ...prev, index: Math.max(0, prev.index - 1) }));
    setIframeSrc(`${HANDBOOK_BASE}${nav.stack[targetIdx]}`);
  };

  const handleForward = () => {
    if (nav.index >= nav.stack.length - 1) return;
    const targetIdx = nav.index + 1;
    navigatingRef.current = true;
    setNav((prev) => ({ ...prev, index: Math.min(prev.stack.length - 1, prev.index + 1) }));
    setIframeSrc(`${HANDBOOK_BASE}${nav.stack[targetIdx]}`);
  };

  const applyHandbookScale = () => {
    try {
      const doc = iframeRef.current?.contentDocument;
      if (!doc?.body) return;
      const basePx = Math.max(10, Math.round(14 * fontScale));
      doc.body.style.setProperty('font-size', `${basePx}px`, 'important');
    } catch {
      // Ignore cross-origin frame access if user clicked an external hyperlink
    }
  };

  useEffect(() => {
    applyHandbookScale();
  }, [fontScale]);

  const handleIframeLoad = () => {
    applyHandbookScale();
    if (navigatingRef.current) {
      navigatingRef.current = false;
      return;
    }
    try {
      const loc = iframeRef.current?.contentWindow?.location;
      if (!loc) return;
      const pathname = loc.pathname || '';
      if (!pathname.startsWith(HANDBOOK_BASE)) return;
      const rel = pathname.slice(HANDBOOK_BASE.length) + (loc.hash || '');
      if (!rel) return;
      setNav((prev) => {
        const cur = prev.stack[prev.index];
        if (cur === rel) return prev;
        const next = prev.stack.slice(0, prev.index + 1);
        next.push(rel);
        return { stack: next, index: next.length - 1 };
      });
    } catch {
      // Ignore cross-origin frame access if user clicked an external hyperlink
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[9500] w-full h-full flex flex-col overflow-hidden ${
        darkMode
          ? 'bg-[#2a2e32] text-[#eff0f1]'
          : 'bg-[#eff0f1] text-[#232629]'
      }`}
    >
      <div className="bg-gradient-to-b from-[#3b4650] to-[#2b343d] text-white px-3 py-2 text-[12.5px] font-medium flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Kturtle Handbook (Offline)</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={HANDBOOK_ONLINE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-white/80 hover:text-white"
              title="Open online KDE documentation"
            >
              <span className="hidden sm:inline">Online</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button type="button" onClick={onClose} aria-label="Close">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          className={`px-2 py-1.5 border-b flex items-center gap-1 overflow-x-auto breeze-scroll shrink-0 ${
            darkMode ? 'bg-[#232629] border-[#3d4247]' : 'bg-[#eff0f1] border-[#d4d6d8]'
          }`}
        >
          <button
            type="button"
            onClick={handleBack}
            disabled={nav.index <= 0}
            aria-label="Back"
            className={`p-1 rounded-[2px] border disabled:opacity-35 shrink-0 ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1] hover:bg-[#353a40]'
                : 'bg-white border-[#c8cdd2] text-[#232629] hover:bg-[#e7ebee]'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleForward}
            disabled={nav.index >= nav.stack.length - 1}
            aria-label="Forward"
            className={`p-1 rounded-[2px] border disabled:opacity-35 shrink-0 ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1] hover:bg-[#353a40]'
                : 'bg-white border-[#c8cdd2] text-[#232629] hover:bg-[#e7ebee]'
            }`}
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigateTo('index.html')}
            aria-label="Home"
            className={`p-1 rounded-[2px] border shrink-0 ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1] hover:bg-[#353a40]'
                : 'bg-white border-[#c8cdd2] text-[#232629] hover:bg-[#e7ebee]'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
          </button>
          <div className={`w-px h-4 mx-0.5 shrink-0 ${darkMode ? 'bg-[#454b52]' : 'bg-[#c8cdd2]'}`} />
          {HANDBOOK_SECTIONS.map((sec) => {
            const active = activeBaseFile === sec.page;
            return (
              <button
                key={sec.page}
                type="button"
                onClick={() => navigateTo(sec.page)}
                className={`px-2 py-0.5 rounded-[2px] text-[11px] font-medium border shrink-0 whitespace-nowrap ${
                  active
                    ? 'bg-[#3daee9] border-[#2980b9] text-white'
                    : darkMode
                    ? 'bg-[#2a2e32] border-[#454b52] text-[#d3d7da] hover:bg-[#353a40]'
                    : 'bg-white border-[#c8cdd2] text-[#232629] hover:bg-[#e7ebee]'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        <iframe
          ref={iframeRef}
          title="Kturtle Offline Handbook"
          src={iframeSrc}
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          onLoad={handleIframeLoad}
          className="w-full flex-1 border-0 bg-white"
        />
    </div>
  );
};

