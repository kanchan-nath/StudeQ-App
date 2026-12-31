import { useState, useRef, useEffect } from "react";
import {
  MoreVertical,
  Pin,
  Pencil,
  FolderInput,
  Share2,
  Trash2,
  Check,
  X,
  FileEdit,
} from "lucide-react";

export default function NoteActionMenu({
  note,
  folders = [],
  onTogglePin,
  onEdit,
  onRename,
  onMove,
  onShare,
  onDelete,
  onToast,
}) {
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState(note.title || "");
  const [showMoveList, setShowMoveList] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef(null);

  const closeMenu = () => {
    setOpen(false);
    setRenaming(false);
    setShowMoveList(false);
    setConfirmDelete(false);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDocDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        closeMenu();
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        closeMenu();
      }
    };
    document.addEventListener("mousedown", onDocDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleRenameSubmit = async (e) => {
    e?.preventDefault();
    const clean = titleDraft.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const ok = await onRename?.(note.id, clean);
      if (ok !== false) {
        closeMenu();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await onShare?.(note.id);
      if (res === null || res === false) {
        onToast?.("Could not generate share link", "error");
        return;
      }
      if (res?.sharePath || res?.shareToken) {
        const path = res.sharePath || `/shared/notes/${res.shareToken}`;
        const fullUrl =
          typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(fullUrl).catch(() => {});
        }
      }
      onToast?.("Share link copied", "success");
    } catch {
      onToast?.("Could not copy share link", "error");
    } finally {
      setBusy(false);
      closeMenu();
    }
  };

  const handleDeleteConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await onDelete?.(note.id);
      if (ok !== false) {
        closeMenu();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={menuRef} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label="Note actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setTitleDraft(note.title || "");
          setOpen((v) => !v);
          setRenaming(false);
          setShowMoveList(false);
          setConfirmDelete(false);
        }}
        className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-[#686274] hover:bg-[#efe9fd] hover:text-[#5b21b6]"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <>
          <div
            className="md:hidden fixed inset-0 z-40 bg-[#1c1926]/35"
            onClick={closeMenu}
            aria-hidden="true"
          />
          <div
            role="menu"
            aria-label={`Actions for ${note.title}`}
            className="fixed inset-x-3 bottom-3 z-50 rounded-2xl bg-white border border-[#e9e4d9] shadow-2xl p-2 space-y-1 max-h-[75vh] overflow-y-auto text-xs md:absolute md:inset-auto md:right-0 md:top-full md:mt-1.5 md:w-56 md:rounded-xl md:shadow-lg md:p-1.5 md:z-40"
          >
            <div className="md:hidden flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-[#e9e4d9] mb-1">
              <span className="font-semibold text-[#1c1926] truncate">{note.title}</span>
              <button
                type="button"
                aria-label="Close note actions"
                onClick={closeMenu}
                className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-lg text-[#686274] hover:bg-[#f3efe6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onTogglePin?.(note.id);
                  closeMenu();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
            >
              <Pin className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
              <span>{note.isPinned ? "Unpin" : "Pin"}</span>
            </button>

            {typeof onEdit === "function" && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  onEdit(note.id);
                }}
                className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
              >
                <FileEdit className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
                <span>Edit note</span>
              </button>
            )}

            {renaming ? (
              <form onSubmit={handleRenameSubmit} className="px-2 py-1.5 space-y-2">
                <input
                  type="text"
                  value={titleDraft}
                  maxLength={160}
                  aria-label="New note title"
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg border border-[#7c3aed] text-xs text-[#1c1926]"
                  autoFocus
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRenaming(false)}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg border border-[#e9e4d9] text-[#686274]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !titleDraft.trim()}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#7c3aed] text-white font-semibold disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setRenaming(true);
                  setConfirmDelete(false);
                }}
                className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
              >
                <Pencil className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
                <span>Rename</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              aria-expanded={showMoveList}
              onClick={() => {
                setShowMoveList((v) => !v);
                setConfirmDelete(false);
              }}
              className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
            >
              <FolderInput className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
              <span>Move to folder</span>
            </button>

            {showMoveList && (
              <div className="pl-3 pr-1 py-1 space-y-1 border-l-2 border-[#efe9fd] ml-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onMove?.(note.id, null);
                      closeMenu();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="w-full min-h-[32px] px-2.5 py-1.5 rounded-lg text-left text-[#3e3a47] hover:bg-[#fbfaf6] flex items-center justify-between"
                >
                  <span>Unfiled</span>
                  {!note.folderId && <Check className="w-3.5 h-3.5 text-[#7c3aed]" />}
                </button>
                {folders.map((f) => {
                  const fid = String(f.id || f._id);
                  const isCurrent = String(note.folderId || "") === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onMove?.(note.id, fid);
                          closeMenu();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="w-full min-h-[32px] px-2.5 py-1.5 rounded-lg text-left text-[#3e3a47] hover:bg-[#fbfaf6] flex items-center justify-between"
                    >
                      <span className="truncate">{f.name}</span>
                      {isCurrent && <Check className="w-3.5 h-3.5 text-[#7c3aed]" />}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={handleShare}
              className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
            >
              <Share2 className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
              <span>Share link</span>
            </button>

            <div className="my-1 border-t border-[#e9e4d9]" />

            {confirmDelete ? (
              <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                <p className="text-[11px] font-medium text-rose-800">
                  Delete &ldquo;{note.title}&rdquo;? This cannot be undone.
                </p>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white border border-[#e9e4d9] text-[#3e3a47] font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDeleteConfirm}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-60"
                  >
                    {busy ? "Deleting..." : "Confirm Delete"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setConfirmDelete(true);
                  setRenaming(false);
                }}
                className="w-full min-h-[36px] px-2.5 py-2 rounded-lg text-left text-rose-700 hover:bg-rose-50 flex items-center gap-2"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
