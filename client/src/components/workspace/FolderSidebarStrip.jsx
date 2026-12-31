import { useState } from "react";
import { Folder, FolderPlus, Pencil, Trash2, Check, X } from "lucide-react";

const SWATCHES = ["#7c3aed", "#5b21b6", "#2563eb", "#059669", "#d97706", "#be123c"];

export default function FolderSidebarStrip({
  folders = [],
  counts = { all: 0, unfiled: 0 },
  selectedFolderId = "all",
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#7c3aed");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const handleCreateSubmit = async (e) => {
    e?.preventDefault();
    const clean = newName.trim();
    if (!clean || busy) return;
    setError("");
    setBusy(true);
    try {
      await onCreateFolder?.({ name: clean, color: newColor });
      setNewName("");
      setNewColor("#7c3aed");
      setCreating(false);
    } catch (err) {
      setError(err?.message || "Could not create folder");
    } finally {
      setBusy(false);
    }
  };

  const handleRenameSubmit = async (folderId) => {
    const clean = editName.trim();
    if (!clean || busy) return;
    setError("");
    setBusy(true);
    try {
      await onRenameFolder?.(folderId, clean);
      setEditingId(null);
      setEditName("");
    } catch (err) {
      setError(err?.message || "Could not rename folder");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDeleteId || busy) return;
    setError("");
    setBusy(true);
    try {
      await onDeleteFolder?.(confirmDeleteId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err?.message || "Could not delete folder");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card-paper p-3.5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={selectedFolderId === "all"}
          onClick={() => onSelectFolder?.("all")}
          className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            selectedFolderId === "all"
              ? "bg-[#efe9fd] text-[#5b21b6] border-[#7c3aed]"
              : "bg-white text-[#3e3a47] border-[#e9e4d9] hover:bg-[#fbfaf6]"
          }`}
        >
          <span>All Notes</span>
          <span className="font-code-mono text-[11px]">{counts.all}</span>
        </button>

        <button
          type="button"
          aria-pressed={selectedFolderId === "unfiled"}
          onClick={() => onSelectFolder?.("unfiled")}
          className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            selectedFolderId === "unfiled"
              ? "bg-[#efe9fd] text-[#5b21b6] border-[#7c3aed]"
              : "bg-white text-[#3e3a47] border-[#e9e4d9] hover:bg-[#fbfaf6]"
          }`}
        >
          <span>Unfiled</span>
          <span className="font-code-mono text-[11px]">{counts.unfiled}</span>
        </button>

        {folders.map((folder) => {
          const fid = String(folder.id || folder._id);
          const active = selectedFolderId === fid;
          if (editingId === fid) {
            return (
              <div
                key={fid}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#7c3aed] bg-[#efe9fd]/40"
              >
                <input
                  type="text"
                  value={editName}
                  maxLength={60}
                  aria-label="Edit folder name"
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (error) setError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleRenameSubmit(fid);
                    }
                    if (e.key === "Escape") {
                      setEditingId(null);
                      setError("");
                    }
                  }}
                  className="w-28 min-h-[32px] bg-white px-2 py-1 rounded-lg border border-[#e9e4d9] text-xs text-[#1c1926]"
                  autoFocus
                />
                <button
                  type="button"
                  aria-label="Save folder name"
                  disabled={busy || !editName.trim()}
                  onClick={() => handleRenameSubmit(fid)}
                  className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center text-[#059669] hover:bg-white rounded-lg disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Cancel folder rename"
                  onClick={() => {
                    setEditingId(null);
                    setError("");
                  }}
                  className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center text-[#686274] hover:bg-white rounded-lg"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          }

          return (
            <div
              key={fid}
              className={`group inline-flex items-center gap-0.5 pl-2.5 pr-1 py-0.5 rounded-xl border text-xs font-semibold transition-colors max-w-full ${
                active
                  ? "bg-[#efe9fd] text-[#5b21b6] border-[#7c3aed]"
                  : "bg-white text-[#3e3a47] border-[#e9e4d9] hover:bg-[#fbfaf6]"
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelectFolder?.(fid)}
                className="min-h-[34px] py-1 pr-1.5 inline-flex items-center gap-1.5 min-w-0"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: folder.color || "#7c3aed" }}
                />
                <Folder className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[140px] sm:max-w-[180px]">{folder.name}</span>
                <span className="font-code-mono text-[11px] shrink-0">{folder.noteCount ?? 0}</span>
              </button>
              <button
                type="button"
                aria-label={`Rename ${folder.name}`}
                onClick={() => {
                  setEditingId(fid);
                  setEditName(folder.name);
                  setError("");
                }}
                className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded-lg text-[#686274] hover:text-[#7c3aed] hover:bg-[#efe9fd]/60 shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${folder.name}`}
                onClick={() => {
                  setConfirmDeleteId(fid);
                  setError("");
                }}
                className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded-lg text-[#686274] hover:text-rose-600 hover:bg-rose-50 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setCreating((c) => !c);
            setError("");
          }}
          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-dashed border-[#7c3aed] text-[#7c3aed] hover:bg-[#efe9fd] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          + New Folder
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-[#e9e4d9]"
        >
          <input
            type="text"
            value={newName}
            maxLength={60}
            placeholder="Folder name"
            aria-label="Folder name"
            onChange={(e) => {
              setNewName(e.target.value);
              if (error) setError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreating(false);
                setError("");
              }
            }}
            className="w-full sm:w-48 min-h-[36px] px-3 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926]"
            autoFocus
          />
          <div className="flex items-center gap-2" role="group" aria-label="Folder color swatches">
            {SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                aria-pressed={newColor === hex}
                onClick={() => setNewColor(hex)}
                style={{ backgroundColor: hex }}
                className={`w-7 h-7 min-w-[28px] min-h-[28px] rounded-full border-2 transition-transform ${
                  newColor === hex ? "border-[#1c1926] scale-110" : "border-white shadow-xs"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!newName.trim() || busy}
              className="btn-violet min-h-[34px] px-3.5 py-1.5 text-xs disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setError("");
              }}
              className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#e9e4d9] text-xs font-medium text-[#3e3a47] hover:bg-[#f3efe6]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      {confirmDeleteId && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#fffbeb] border border-[#d97706]/40 text-xs">
          <span className="text-[#1c1926]">
            Notes in this folder will move to <strong>Unfiled</strong>. Delete folder?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDeleteId(null)}
              className="min-h-[34px] px-3 py-1.5 rounded-lg bg-white border border-[#e9e4d9] text-[#3e3a47] font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDeleteConfirm}
              className="min-h-[34px] px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold disabled:opacity-60"
            >
              {busy ? "Deleting..." : "Confirm Delete"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
