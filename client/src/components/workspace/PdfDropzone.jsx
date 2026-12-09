import { useRef, useState } from "react";
import { UploadCloud, FileText, X, RefreshCw, AlertCircle } from "lucide-react";
import { formatFileSize } from "../../lib/pdfFileUtils.js";

export default function PdfDropzone({
  file = null,
  onFileSelect,
  onFileRemove,
  error = "",
  compact = false,
  inputId = "pdf-capture-input",
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const openPicker = () => {
    inputRef.current?.click();
  };

  const handleFiles = (fileList) => {
    const picked = fileList?.[0];
    if (!picked) return;
    onFileSelect?.(picked);
  };

  const handleInputChange = (e) => {
    handleFiles(e.target.files);
    e.target.value = "";
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer?.files);
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept=".pdf,application/pdf"
        aria-label="Select PDF file"
        onChange={handleInputChange}
        className="sr-only"
      />

      {file ? (
        <div className="rounded-xl border border-[#d9ccf8] bg-[#efe9fd]/40 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-[#7c3aed] text-white inline-flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1c1926] truncate">{file.name}</p>
              <p className="text-xs font-code-mono text-[#5b21b6]">
                PDF · {formatFileSize(file.size)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openPicker}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d9ccf8] text-xs font-semibold text-[#5b21b6] hover:bg-[#efe9fd] inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Replace
            </button>
            <button
              type="button"
              aria-label="Remove PDF file"
              onClick={() => onFileRemove?.()}
              className="p-1.5 rounded-lg text-[#686274] hover:bg-white hover:text-rose-600 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label="Drop PDF here or click to select a PDF file"
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed transition-colors cursor-pointer text-center ${
            compact ? "px-4 py-5" : "px-5 py-7"
          } ${
            isDragging
              ? "border-[#7c3aed] bg-[#efe9fd]/65"
              : "border-[#d9ccf8] bg-[#fbfaf6] hover:border-[#7c3aed] hover:bg-[#efe9fd]/35"
          }`}
        >
          <div className="flex flex-col items-center justify-center gap-2">
            <span className="w-10 h-10 rounded-xl bg-[#efe9fd] text-[#7c3aed] inline-flex items-center justify-center">
              <UploadCloud className="w-5 h-5" />
            </span>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#1c1926]">
                Drop your PDF here or click to browse
              </p>
              <p className="text-xs text-[#686274]">
                Lecture slides, textbooks, or research papers ·{" "}
                <span className="font-code-mono text-[#5b21b6]">PDF up to 20 MB</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-1.5"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
