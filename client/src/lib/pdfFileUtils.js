const MAX_PDF_BYTES = 20 * 1024 * 1024;

export function stripPdfExtension(filename = "") {
  return String(filename).replace(/\.pdf$/i, "").trim();
}

export function formatFileSize(bytes = 0) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function validatePdfFile(file) {
  if (!file) return { valid: false, error: "Please drop or select a PDF file to synthesize." };
  const isPdfMime = file.type === "application/pdf";
  const isPdfExt = /\.pdf$/i.test(file.name || "");
  if (!isPdfMime && !isPdfExt) {
    return { valid: false, error: "Only PDF files are supported. Please select a .pdf document." };
  }
  if (file.size > MAX_PDF_BYTES) {
    return { valid: false, error: "PDF file exceeds the 20 MB limit. Please choose a smaller file." };
  }
  return { valid: true, error: "" };
}
