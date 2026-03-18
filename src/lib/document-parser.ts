/**
 * Client-side document parser for extracting text from uploaded files.
 * Supports: .txt, .md, .pdf, .docx
 */

export interface ParsedDocument {
  filename: string;
  text: string;
  fileType: string;
  sizeBytes: number;
}

const SUPPORTED_EXTENSIONS = [".txt", ".md", ".pdf", ".docx"];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export function isSupportedFile(file: File): boolean {
  const ext = getExtension(file.name);
  return SUPPORTED_EXTENSIONS.includes(ext);
}

export function getSupportedExtensions(): string[] {
  return [...SUPPORTED_EXTENSIONS];
}

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx).toLowerCase() : "";
}

export async function parseDocument(file: File): Promise<ParsedDocument> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`File too large. Maximum size is 10MB, got ${(file.size / 1024 / 1024).toFixed(1)}MB.`);
  }

  const ext = getExtension(file.name);

  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new Error(
      `Unsupported file type "${ext}". Supported: ${SUPPORTED_EXTENSIONS.join(", ")}`
    );
  }

  let text: string;

  switch (ext) {
    case ".txt":
    case ".md":
      text = await parseTextFile(file);
      break;
    case ".pdf":
      text = await parsePdfFile(file);
      break;
    case ".docx":
      text = await parseDocxFile(file);
      break;
    default:
      throw new Error(`Unsupported file type: ${ext}`);
  }

  if (!text.trim()) {
    throw new Error("Could not extract any text from the file. The file may be empty or contain only images.");
  }

  return {
    filename: file.name,
    text: text.trim(),
    fileType: ext.replace(".", ""),
    sizeBytes: file.size,
  };
}

async function parseTextFile(file: File): Promise<string> {
  return file.text();
}

async function parsePdfFile(file: File): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist");

  // Set worker source to use the bundled worker
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pages.push(pageText);
  }

  return pages.join("\n\n");
}

async function parseDocxFile(file: File): Promise<string> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}
