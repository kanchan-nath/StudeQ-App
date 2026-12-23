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
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const handleCreateSubmit = async (e) => {
    e?.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    setError("");
    try {
      await onCreateFolder?.({ name: clean, color: newColor });
      setNewName("");
      setNewColor("#7c3aed");
      setCreating(false);
    } catch (err) {
      setError(err?.message || "Could not create folder");
    }
  };

  const handleRenameSubmit = async (folderId) => {
    const clean = editName.trim();
    if (!clean) return;
    await onRenameFolder?.(folderId, clean);
    setEditingId(null);
    setEditName("");
  };

  return (
    <div className="card-paper p-3.5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={selectedFolderId === "all"}
          onClick={() => onSelectFolder?.("all")}
          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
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
          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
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
              <div key={fid} className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#7c3aed] bg-[#efe9fd]/40">
                <input
                  type="text"
                  value={editName}
                  maxLength={60}
                  aria-label="Edit folder name"
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleRenameSubmit(fid);
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  className="w-28 bg-white px-2 py-0.5 rounded-lg border border-[#e9e4d9] text-xs text-[#1c1926]"
                  autoFocus
                />
                <button
                  type="button"
                  aria-label="Save folder name"
                  onClick={() => handleRenameSubmit(fid)}
                  className="p-1 text-[#059669] hover:bg-white rounded"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Cancel folder rename"
                  onClick={() => setEditingId(null)}
                  className="p-1 text-[#686274] hover:bg-white rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          }

          return (
            <div
              key={fid}
              className={`group inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                active
                  ? "bg-[#efe9fd] text-[#5b21b6] border-[#7c3aed]"
                  : "bg-white text-[#3e3a47] border-[#e9e4d9] hover:bg-[#fbfaf6]"
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelectFolder?.(fid)}
                className="inline-flex items-center gap-1.5"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: folder.color || "#7c3aed" }}
                />
                <Folder className="w-3.5 h-3.5 shrink-0" />
                <span>{folder.name}</span>
                <span className="font-code-mono text-[11px]">{folder.noteCount ?? 0}</span>
              </button>
              <button
                type="button"
                aria-label={`Rename ${folder.name}`}
                onClick={() => {
                  setEditingId(fid);
                  setEditName(folder.name);
                }}
                className="p-0.5 ml-1 rounded text-[#686274] hover:text-[#7c3aed]"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label={`Delete ${folder.name}`}
                onClick={() => setConfirmDeleteId(fid)}
                className="p-0.5 rounded text-[#686274] hover:text-rose-600"
              >
                <Trash2 className="w-3 h-3" />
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
          className="px-3 py-1.5 rounded-xl border border-dashed border-[#7c3aed] text-[#7c3aed] hover:bg-[#efe9fd] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          + New Folder
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreateSubmit} className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#e9e4d9]">
          <input
            type="text"
            value={newName}
            maxLength={60}
            placeholder="Folder name"
            aria-label="Folder name"
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setCreating(false);
            }}
            className="px-3 py-1.5 rounded-xl border border-[#e9e4d9] bg-[#fbfaf6] text-xs text-[#1c1926] w-48"
            autoFocus
          />
          <div className="flex items-center gap-1">
            {SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                onClick={() => setNewColor(hex)}
                style={{ backgroundColor: hex }}
                className={`w-5 h-5 rounded-full border-2 ${
                  newColor === hex ? "border-[#1c1926] scale-110" : "border-white"
                }`}
              />
            ))}
          </div>
          <button
            type="submit"
            disabled={!newName.trim()}
            className="btn-violet px-3 py-1.5 text-xs disabled:opacity-50"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setCreating(false)}
            className="px-2.5 py-1.5 rounded-xl border border-[#e9e4d9] text-xs text-[#3e3a47]"
          >
            Cancel
          </button>
          {error && <span className="text-xs text-rose-600">{error}</span>}
        </form>
      )}

      {confirmDeleteId && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#fffbeb] border border-[#d97706]/40 text-xs">
          <span className="text-[#1c1926]">
            Notes in this folder will move to <strong>Unfiled</strong>. Delete folder?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#e9e4d9] text-[#3e3a47]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await onDeleteFolder?.(confirmDeleteId);
                setConfirmDeleteId(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
