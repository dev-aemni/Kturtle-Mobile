import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  FileCode2,
  FilePlus,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Home,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  checkNativeStorageAccess,
  ensureTurtleFilename,
  getFolderDisplayPath,
  getParentRelFolder,
  normalizeRelFolder,
  requestNativeStorageAccess,
  SavedProject,
} from '../kturtle/storage';

interface ScriptsDrawerProps {
  open: boolean;
  onClose: () => void;
  darkMode: boolean;
  projects: SavedProject[];
  folders: string[];
  activeProjectId: string | null;
  currentFolder: string;
  onChangeFolder: (folder: string) => void;
  onOpenProject: (proj: SavedProject) => void;
  onCreateFile: (name: string, folder: string) => void;
  onCreateFolder: (relFolder: string) => void;
  onRenameFile: (id: string, newName: string) => void;
  onDeleteFile: (id: string) => void;
  onMoveFile: (id: string, targetFolder: string) => void;
  onRenameFolder: (oldFolder: string, newFolder: string) => void;
  onDeleteFolder: (folder: string) => void;
  onRefreshScripts?: () => void;
}

export const ScriptsDrawer: React.FC<ScriptsDrawerProps> = ({
  open,
  onClose,
  darkMode,
  projects,
  folders,
  activeProjectId,
  currentFolder,
  onChangeFolder,
  onOpenProject,
  onCreateFile,
  onCreateFolder,
  onRenameFile,
  onDeleteFile,
  onMoveFile,
  onRenameFolder,
  onDeleteFolder,
  onRefreshScripts,
}) => {
  const normCurrent = normalizeRelFolder(currentFolder);
  const [creatingKind, setCreatingKind] = useState<'file' | 'folder' | null>(null);
  const [createDraft, setCreateDraft] = useState('');
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameFileDraft, setRenameFileDraft] = useState('');
  const [movingFileId, setMovingFileId] = useState<string | null>(null);
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<string | null>(null);
  const [hasStorageAccess, setHasStorageAccess] = useState<boolean | null>(null);
  const [pickingFolder, setPickingFolder] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [open, onRefreshScripts]);

  // All known folders (explicit empty folders + folders inferred from saved projects)
  const allFolders = useMemo(() => {
    const set = new Set<string>();
    const addWithParents = (f: string) => {
      const norm = normalizeRelFolder(f);
      if (!norm) return;
      const parts = norm.split('/');
      let acc = '';
      for (const p of parts) {
        acc = acc ? `${acc}/${p}` : p;
        set.add(acc);
      }
    };
    for (const f of folders) addWithParents(f);
    for (const p of projects) {
      if (p.folder) addWithParents(p.folder);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [folders, projects]);

  // Direct child folders of currentFolder
  const childFolders = useMemo(() => {
    const prefix = normCurrent ? `${normCurrent}/` : '';
    return allFolders
      .filter((f) => {
        if (prefix) {
          if (!f.startsWith(prefix)) return false;
          const rest = f.slice(prefix.length);
          return rest.length > 0 && !rest.includes('/');
        }
        return !f.includes('/');
      })
      .map((fullPath) => ({
        fullPath,
        label: normCurrent ? fullPath.slice(prefix.length) : fullPath,
      }));
  }, [allFolders, normCurrent]);

  // Direct child files inside currentFolder
  const childFiles = useMemo(() => {
    return projects
      .filter((p) => normalizeRelFolder(p.folder) === normCurrent)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [projects, normCurrent]);

  const handleSubmitCreate = () => {
    const trimmed = createDraft.trim();
    if (!trimmed) {
      setCreatingKind(null);
      return;
    }
    if (creatingKind === 'file') {
      onCreateFile(trimmed, normCurrent);
    } else if (creatingKind === 'folder') {
      const target = normCurrent ? `${normCurrent}/${trimmed}` : trimmed;
      onCreateFolder(normalizeRelFolder(target));
    }
    setCreateDraft('');
    setCreatingKind(null);
    setPickingFolder(false);
  };

  const handleOpenFolderClick = async () => {
    if (hasStorageAccess === false) {
      await handleGrantAccess();
    }
    onRefreshScripts?.();
    setCreatingKind(null);
    setPickingFolder(true);
  };

  const handleGrantAccess = async () => {
    const granted = await requestNativeStorageAccess();
    if (granted) {
      setHasStorageAccess(true);
      onRefreshScripts?.();
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    if (dx < -55 && dy < 70) {
      onClose();
    }
  };

  if (!open) return null;

  const surface = darkMode
    ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
    : 'bg-[#eff0f1] border-[#bfc4c8] text-[#232629]';
  const listSurface = darkMode ? 'bg-[#1b1e20]' : 'bg-[#fcfcfc]';
  const borderCls = darkMode ? 'border-[#3d4247]' : 'border-[#d4d6d8]';
  const hoverRow = darkMode ? 'hover:bg-[#23272b]' : 'hover:bg-[#f0f4f8]';
  const iconBtn = darkMode
    ? 'text-[#b6bec4] hover:bg-[#3daee9]/20'
    : 'text-[#4d565d] hover:bg-[#3daee9]/20';

  return (
    <div
      className="fixed inset-0 z-[9400] flex bg-black/35 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        className={`h-full w-[280px] max-w-[84vw] border-r shadow-2xl flex flex-col overflow-hidden ${surface}`}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        aria-label="Scripts Workspace"
      >
        {/* Header */}
        <div className="bg-gradient-to-b from-[#3b4650] to-[#2b343d] text-white px-2.5 py-2 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <Folder className="w-3.5 h-3.5 text-[#3daee9] shrink-0" />
            <span className="text-[12px] font-medium truncate">Scripts</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onRefreshScripts && (
              <button
                type="button"
                onClick={onRefreshScripts}
                className="p-1 rounded hover:bg-white/15"
                title="Refresh files"
                aria-label="Refresh files"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-white/15"
              aria-label="Close Scripts drawer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Folder path & Up navigation */}
        <div
          className={`px-2 py-1.5 border-b flex items-center gap-1.5 shrink-0 ${borderCls} ${
            darkMode ? 'bg-[#232629]' : 'bg-[#f4f6f8]'
          }`}
        >
          <button
            type="button"
            disabled={!normCurrent}
            onClick={() => onChangeFolder(getParentRelFolder(normCurrent))}
            className={`p-1 rounded-[2px] border shrink-0 disabled:opacity-35 ${
              darkMode
                ? 'bg-[#2a2e32] border-[#454b52] hover:bg-[#353a40]'
                : 'bg-white border-[#c8cdd2] hover:bg-[#e7ebee]'
            }`}
            title="Parent folder"
            aria-label="Go to parent folder"
          >
            <ArrowUp className="w-3 h-3" />
          </button>
          <span className="text-[10px] font-mono text-[#7f8c8d] truncate flex-1">
            {getFolderDisplayPath(normCurrent)}
          </span>
          {normCurrent && (
            <button
              type="button"
              onClick={() => {
                onChangeFolder('');
                setPickingFolder(false);
                setCreatingKind(null);
              }}
              className={`p-1 rounded-[2px] border shrink-0 ${
                darkMode
                  ? 'bg-[#2a2e32] border-[#454b52] hover:bg-[#353a40]'
                  : 'bg-white border-[#c8cdd2] hover:bg-[#e7ebee]'
              }`}
              title="Back to Scripts root"
              aria-label="Back to Scripts root"
            >
              <Home className="w-3 h-3" />
            </button>
          )}
          {hasStorageAccess === false && (
            <button
              type="button"
              onClick={() => void handleGrantAccess()}
              className="shrink-0 px-1.5 py-0.5 text-[10px] font-medium rounded-[2px] bg-[#3daee9] text-white hover:bg-[#31a0db]"
            >
              Allow
            </button>
          )}
        </div>

        {/* Create / Open actions */}
        {!normCurrent ? (
          <div className={`px-2 py-2 border-b flex flex-col gap-1.5 shrink-0 ${borderCls}`}>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPickingFolder(false);
                  setCreatingKind('folder');
                  setCreateDraft('');
                }}
                className={`flex-1 min-h-[30px] px-2 py-1 rounded-[2px] border text-[11px] font-medium flex items-center justify-center gap-1 ${
                  darkMode
                    ? 'bg-[#1c4b6e] border-[#3daee9]/50 text-[#d4edff] hover:bg-[#235c86]'
                    : 'bg-[#e3f2fd] border-[#9cc9ea] text-[#154c73] hover:bg-[#cfe8fa]'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">New Project</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOpenFolderClick()}
                className={`flex-1 min-h-[30px] px-2 py-1 rounded-[2px] border text-[11px] font-medium flex items-center justify-center gap-1 ${
                  pickingFolder
                    ? 'border-[#3daee9] bg-[#3daee9]/15'
                    : darkMode
                    ? 'bg-[#31363b] border-[#4f565e] hover:border-[#3daee9]'
                    : 'bg-white border-[#c8cdd2] hover:border-[#3daee9]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#d4a017] shrink-0" />
                <span className="truncate">Open Folder</span>
              </button>
            </div>
            {pickingFolder && (
              <div className="text-[10.5px] text-[#7f8c8d] px-0.5">
                {childFolders.length > 0
                  ? 'Tap a project folder below to open it and add files inside.'
                  : 'No project folders yet. Tap New Project to create one in Scripts root.'}
              </div>
            )}
          </div>
        ) : (
          <div className={`px-2 py-1.5 border-b flex items-center gap-1.5 shrink-0 ${borderCls}`}>
            <button
              type="button"
              onClick={() => {
                setCreatingKind('file');
                setCreateDraft('');
              }}
              className={`flex-1 min-h-[26px] px-2 py-1 rounded-[2px] border text-[11px] flex items-center justify-center gap-1 ${
                darkMode
                  ? 'bg-[#31363b] border-[#4f565e] hover:border-[#3daee9]'
                  : 'bg-white border-[#c8cdd2] hover:border-[#3daee9]'
              }`}
            >
              <FilePlus className="w-3.5 h-3.5 text-[#3daee9]" />
              <span>New File</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingKind('folder');
                setCreateDraft('');
              }}
              className={`flex-1 min-h-[26px] px-2 py-1 rounded-[2px] border text-[11px] flex items-center justify-center gap-1 ${
                darkMode
                  ? 'bg-[#31363b] border-[#4f565e] hover:border-[#3daee9]'
                  : 'bg-white border-[#c8cdd2] hover:border-[#3daee9]'
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#d4a017]" />
              <span>New Folder</span>
            </button>
          </div>
        )}

        {creatingKind && (
          <div className={`px-2 py-1.5 border-b flex items-center gap-1 shrink-0 ${borderCls}`}>
            <input
              type="text"
              value={createDraft}
              autoFocus
              placeholder={
                creatingKind === 'file'
                  ? 'helper.turtle'
                  : normCurrent
                  ? 'subfolder name'
                  : 'project folder name'
              }
              onChange={(e) => setCreateDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSubmitCreate();
                if (e.key === 'Escape') setCreatingKind(null);
              }}
              className={`flex-1 min-w-0 px-1.5 py-1 text-[11.5px] border border-[#3daee9] rounded-[2px] outline-none ${
                darkMode ? 'bg-[#1b1e20] text-[#eff0f1]' : 'bg-white text-[#232629]'
              }`}
            />
            <button
              type="button"
              onClick={handleSubmitCreate}
              className="px-2 py-1 text-[11px] bg-[#3daee9] text-white rounded-[2px]"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setCreatingKind(null)}
              className="p-1 text-[#7f8c8d]"
              aria-label="Cancel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Tree contents */}
        <div className={`flex-1 min-h-0 overflow-auto breeze-scroll divide-y ${listSurface} ${darkMode ? 'divide-[#2f3439]' : 'divide-[#eceeef]'}`}>
          {!normCurrent && (
            <div
              className={`px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide flex items-center justify-between ${
                darkMode ? 'bg-[#232629] text-[#9cb1c4]' : 'bg-[#f4f6f8] text-[#5a6066]'
              }`}
            >
              <span>Project Folders</span>
              <span>{childFolders.length}</span>
            </div>
          )}
          {!normCurrent && childFolders.length === 0 ? (
            <div className="px-3 py-3 text-center text-[11px] text-[#7f8c8d]">
              No project folders yet. Use <span className="font-medium">New Project</span> to group
              multiple <span className="font-mono">.turtle</span> files together.
            </div>
          ) : null}
          {normCurrent && childFolders.length === 0 && childFiles.length === 0 ? (
            <div className="p-5 text-center text-[11.5px] text-[#7f8c8d]">
              Empty folder. Tap New File or New Folder to add scripts here.
            </div>
          ) : null}
          <>
              {childFolders.map((fld) => {
                const isRenaming = renamingFolder === fld.fullPath;
                const isConfirmingDel = confirmDeleteFolder === fld.fullPath;
                return (
                  <div
                    key={`dir_${fld.fullPath}`}
                    className={`px-2 py-1.5 flex items-center gap-1.5 text-[12px] ${hoverRow}`}
                  >
                    <Folder className="w-3.5 h-3.5 text-[#d4a017] shrink-0" />
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <input
                          type="text"
                          value={renameFolderDraft}
                          autoFocus
                          onChange={(e) => setRenameFolderDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const nextName = renameFolderDraft.trim();
                              if (nextName) {
                                const parent = getParentRelFolder(fld.fullPath);
                                const target = normalizeRelFolder(parent ? `${parent}/${nextName}` : nextName);
                                if (target) onRenameFolder(fld.fullPath, target);
                              }
                              setRenamingFolder(null);
                            } else if (e.key === 'Escape') {
                              setRenamingFolder(null);
                            }
                          }}
                          onBlur={() => setRenamingFolder(null)}
                          className={`w-full px-1 py-0.5 text-[11.5px] border border-[#3daee9] rounded-[2px] outline-none ${
                            darkMode ? 'bg-[#2a2e32] text-[#eff0f1]' : 'bg-white text-[#232629]'
                          }`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onChangeFolder(fld.fullPath)}
                          className="w-full text-left truncate font-medium"
                        >
                          {fld.label}
                        </button>
                      )}
                    </div>
                    {isConfirmingDel ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteFolder(fld.fullPath);
                            setConfirmDeleteFolder(null);
                          }}
                          className="px-1.5 py-0.5 text-[10px] bg-[#c62828] text-white rounded-[2px]"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFolder(null)}
                          className="p-0.5 text-[#7f8c8d]"
                          aria-label="Cancel delete"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolder(fld.fullPath);
                            setRenameFolderDraft(fld.label);
                          }}
                          className={`min-h-[24px] min-w-[24px] flex items-center justify-center rounded-[2px] ${iconBtn}`}
                          title="Rename folder"
                          aria-label={`Rename folder ${fld.label}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFolder(fld.fullPath)}
                          className={`min-h-[24px] min-w-[24px] flex items-center justify-center rounded-[2px] ${
                            darkMode
                              ? 'hover:bg-[#5c262b] text-[#ff8f98]'
                              : 'hover:bg-[#f8d7da] text-[#a80000]'
                          }`}
                          title="Delete folder"
                          aria-label={`Delete folder ${fld.label}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {!normCurrent && (
                <div
                  className={`px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide flex items-center justify-between ${
                    darkMode ? 'bg-[#232629] text-[#9cb1c4]' : 'bg-[#f4f6f8] text-[#5a6066]'
                  }`}
                >
                  <span>Root Scripts</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPickingFolder(false);
                      setCreatingKind('file');
                      setCreateDraft('');
                    }}
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[2px] text-[10px] font-medium normal-case tracking-normal ${
                      darkMode
                        ? 'text-[#6cb6ff] hover:bg-[#3daee9]/20'
                        : 'text-[#154c73] hover:bg-[#3daee9]/15'
                    }`}
                  >
                    <FilePlus className="w-3 h-3" />
                    <span>+ File</span>
                  </button>
                </div>
              )}

              {!normCurrent && childFiles.length === 0 ? (
                <div className="px-3 py-3 text-center text-[11px] text-[#7f8c8d]">
                  Single scripts saved directly to <span className="font-mono">Scripts/</span> appear here.
                </div>
              ) : null}

              {childFiles.map((proj) => {
                const isActive = proj.id === activeProjectId;
                const isRenaming = renamingFileId === proj.id;
                const isMoving = movingFileId === proj.id;
                return (
                  <div
                    key={proj.id}
                    className={`px-2 py-1.5 flex flex-col gap-1 text-[12px] ${
                      isActive
                        ? darkMode
                          ? 'bg-[#1c3d57]'
                          : 'bg-[#e3f2fd]/80'
                        : hoverRow
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <FileCode2 className="w-3.5 h-3.5 text-[#3daee9] shrink-0" />
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <input
                            type="text"
                            value={renameFileDraft}
                            autoFocus
                            onChange={(e) => setRenameFileDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                if (renameFileDraft.trim()) onRenameFile(proj.id, renameFileDraft.trim());
                                setRenamingFileId(null);
                              } else if (e.key === 'Escape') {
                                setRenamingFileId(null);
                              }
                            }}
                            onBlur={() => setRenamingFileId(null)}
                            className={`w-full px-1 py-0.5 text-[11.5px] border border-[#3daee9] rounded-[2px] outline-none ${
                              darkMode ? 'bg-[#2a2e32] text-[#eff0f1]' : 'bg-white text-[#232629]'
                            }`}
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenProject(proj);
                              onClose();
                            }}
                            className="w-full text-left truncate"
                          >
                            {ensureTurtleFilename(proj.name)}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMovingFileId(isMoving ? null : proj.id)}
                          className={`min-h-[24px] min-w-[24px] flex items-center justify-center rounded-[2px] ${iconBtn}`}
                          title="Move to folder"
                          aria-label={`Move ${proj.name}`}
                        >
                          <FolderInput className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFileId(proj.id);
                            setRenameFileDraft(proj.name);
                          }}
                          className={`min-h-[24px] min-w-[24px] flex items-center justify-center rounded-[2px] ${iconBtn}`}
                          title="Rename file"
                          aria-label={`Rename ${proj.name}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFile(proj.id)}
                          className={`min-h-[24px] min-w-[24px] flex items-center justify-center rounded-[2px] ${
                            darkMode
                              ? 'hover:bg-[#5c262b] text-[#ff8f98]'
                              : 'hover:bg-[#f8d7da] text-[#a80000]'
                          }`}
                          title="Delete file"
                          aria-label={`Delete ${proj.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {isMoving && (
                      <div className="flex items-center gap-1 pl-5">
                        <select
                          value={normalizeRelFolder(proj.folder)}
                          onChange={(e) => {
                            onMoveFile(proj.id, e.target.value);
                            setMovingFileId(null);
                          }}
                          className={`flex-1 px-1.5 py-0.5 text-[10.5px] border rounded-[2px] ${
                            darkMode
                              ? 'bg-[#2a2e32] border-[#454b52] text-[#eff0f1]'
                              : 'bg-white border-[#c8cdd2] text-[#232629]'
                          }`}
                        >
                          <option value="">/ (Scripts root)</option>
                          {allFolders.map((f) => (
                            <option key={f} value={f}>
                              /{f}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setMovingFileId(null)}
                          className="p-0.5 text-[#7f8c8d]"
                          aria-label="Cancel move"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </>
        </div>

        <div className={`px-2.5 py-1 border-t text-[10px] text-[#7f8c8d] shrink-0 ${borderCls}`}>
          Swipe left to close · Use <span className="font-mono">import "name"</span>
        </div>
      </aside>
    </div>
  );
};
