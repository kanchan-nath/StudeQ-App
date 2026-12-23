import { useState, useRef, useEffect } from "react";
import {
  MoreVertical,
  Pin,
  Pencil,
  FolderInput,
  Share2,
  Trash2,
  Check,
} from "lucide-react";

export default function NoteActionMenu({
  note,
  folders = [],
  onTogglePin,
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
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
        setRenaming(false);
        setShowMoveList(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        setRenaming(false);
        setShowMoveList(false);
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
    if (!clean) return;
    await onRename?.(note.id, clean);
    setRenaming(false);
    setOpen(false);
  };

  const handleShare = async () => {
    try {
      const res = await onShare?.(note.id);
      const path = res?.sharePath || `/notes/${note.id}`;
      const fullUrl =
        typeof window !== "undefined" ? `${window.location.origin}${path}` : path;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl);
      }
      onToast?.("Share link copied", "success");
    } catch {
      onToast?.("Could not copy share link", "error");
    } finally {
      setOpen(false);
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
        }}
        className="p-1.5 rounded-lg text-[#686274] hover:bg-[#efe9fd] hover:text-[#5b21b6]"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white border border-[#e9e4d9] shadow-lg p-1.5 z-30 space-y-0.5 text-xs"
        >
          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              await onTogglePin?.(note.id);
              setOpen(false);
            }}
            className="w-full px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
          >
            <Pin className="w-3.5 h-3.5 text-[#7c3aed]" />
            <span>{note.isPinned ? "Unpin" : "Pin"}</span>
          </button>

          {renaming ? (
            <form onSubmit={handleRenameSubmit} className="px-2 py-1.5 space-y-1.5">
              <input
                type="text"
                value={titleDraft}
                aria-label="New note title"
                onChange={(e) => setTitleDraft(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-[#7c3aed] text-xs text-[#1c1926]"
                autoFocus
              />
              <div className="flex justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setRenaming(false)}
                  className="px-2 py-1 rounded text-[#686274]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-2 py-1 rounded bg-[#7c3aed] text-white font-semibold"
                >
                  Save
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              role="menuitem"
              onClick={() => setRenaming(true)}
              className="w-full px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5 text-[#7c3aed]" />
              <span>Rename</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => setShowMoveList((v) => !v)}
            className="w-full px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
          >
            <FolderInput className="w-3.5 h-3.5 text-[#7c3aed]" />
            <span>Move to folder</span>
          </button>

          {showMoveList && (
            <div className="pl-3 pr-1 py-1 space-y-0.5 border-l-2 border-[#efe9fd] ml-2">
              <button
                type="button"
                onClick={async () => {
                  await onMove?.(note.id, null);
                  setOpen(false);
                }}
                className="w-full px-2 py-1 rounded text-left text-[#3e3a47] hover:bg-[#fbfaf6] flex items-center justify-between"
              >
                <span>Unfiled</span>
                {!note.folderId && <Check className="w-3 h-3 text-[#7c3aed]" />}
              </button>
              {folders.map((f) => {
                const fid = String(f.id || f._id);
                const isCurrent = String(note.folderId || "") === fid;
                return (
                  <button
                    key={fid}
                    type="button"
                    onClick={async () => {
                      await onMove?.(note.id, fid);
                      setOpen(false);
                    }}
                    className="w-full px-2 py-1 rounded text-left text-[#3e3a47] hover:bg-[#fbfaf6] flex items-center justify-between"
                  >
                    <span className="truncate">{f.name}</span>
                    {isCurrent && <Check className="w-3 h-3 text-[#7c3aed]" />}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={handleShare}
            className="w-full px-2.5 py-2 rounded-lg text-left text-[#1c1926] hover:bg-[#efe9fd] flex items-center gap-2"
          >
            <Share2 className="w-3.5 h-3.5 text-[#7c3aed]" />
            <span>Share link</span>
          </button>

          <div className="my-1 border-t border-[#e9e4d9]" />

          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              await onDelete?.(note.id);
              setOpen(false);
            }}
            className="w-full px-2.5 py-2 rounded-lg text-left text-rose-700 hover:bg-rose-50 flex items-center gap-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      )}
    </div>
  );
}
