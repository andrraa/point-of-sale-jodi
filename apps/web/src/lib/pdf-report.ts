export interface PdfColumn {
  label: string;
  width: number; // proportional weight
  align?: "left" | "right";
}

export interface PdfReportInput {
  fileName: string;
  storeName: string;
  title: string;
  subtitle: string;
  columns: PdfColumn[];
  rows: string[][];
  summaryLines?: string[];
  landscape?: boolean;
}

function sanitizeAscii(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function truncateToChars(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return text.slice(0, maxChars);
  return `${text.slice(0, maxChars - 2)}..`;
}

/**
 * Generates a valid multi-page A4 PDF 1.4 binary using built-in Helvetica fonts.
 * Zero external dependencies and zero server CPU load on Cloudflare Workers Free Tier.
 */
export function buildReportPdfBytes(input: PdfReportInput): Uint8Array {
  const pageWidth = input.landscape ? 842 : 595;
  const pageHeight = input.landscape ? 595 : 842;
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;
  const totalWeight = input.columns.reduce((s, c) => s + c.width, 0) || 1;
  const colWidths = input.columns.map((c) => (c.width / totalWeight) * contentWidth);

  const rowHeight = 17;
  const headerTopY = pageHeight - margin;
  const tableTopYFirst = headerTopY - 58;
  const tableTopYNext = headerTopY - 24;
  const bottomLimit = margin + 28;

  const pageStreams: string[] = [];
  let rowIndex = 0;

  while (rowIndex < input.rows.length || pageStreams.length === 0) {
    const isFirst = pageStreams.length === 0;
    const cmds: string[] = [];
    let y = isFirst ? tableTopYFirst : tableTopYNext;

    if (isFirst) {
      cmds.push("BT", "/F2 13 Tf", `${margin} ${headerTopY - 12} Td`, `(${sanitizeAscii(input.storeName)}) Tj`, "ET");
      cmds.push("BT", "/F2 11 Tf", `${margin} ${headerTopY - 29} Td`, `(${sanitizeAscii(input.title)}) Tj`, "ET");
      cmds.push("BT", "/F1 8.5 Tf", `${margin} ${headerTopY - 43} Td`, `(${sanitizeAscii(input.subtitle)}) Tj`, "ET");
    }

    // Table header background
    cmds.push("0.92 0.95 0.96 rg");
    cmds.push(`${margin} ${y - 4} ${contentWidth} ${rowHeight + 2} re f`);
    cmds.push("0 0 0 rg");

    let x = margin;
    input.columns.forEach((col, i) => {
      const w = colWidths[i] ?? 60;
      const maxChars = Math.max(4, Math.floor((w - 6) / 4.8));
      const label = sanitizeAscii(truncateToChars(col.label, maxChars));
      const tx = col.align === "right" ? x + w - 4 - label.length * 4.6 : x + 4;
      cmds.push("BT", "/F2 8.5 Tf", `${Math.max(x + 2, tx).toFixed(1)} ${y + 1} Td`, `(${label}) Tj`, "ET");
      x += w;
    });

    y -= rowHeight + 4;

    while (rowIndex < input.rows.length && y > bottomLimit) {
      const row = input.rows[rowIndex]!;
      let rx = margin;
      input.columns.forEach((col, i) => {
        const w = colWidths[i] ?? 60;
        const maxChars = Math.max(4, Math.floor((w - 6) / 4.5));
        const val = sanitizeAscii(truncateToChars(row[i] ?? "", maxChars));
        const tx = col.align === "right" ? rx + w - 4 - val.length * 4.4 : rx + 4;
        cmds.push("BT", "/F1 8 Tf", `${Math.max(rx + 2, tx).toFixed(1)} ${y} Td`, `(${val}) Tj`, "ET");
        rx += w;
      });
      cmds.push("0.86 0.89 0.90 RG 0.4 w", `${margin} ${y - 4} m ${margin + contentWidth} ${y - 4} l S`);
      y -= rowHeight;
      rowIndex += 1;
    }

    // Summary block on last page if space permits
    if (rowIndex >= input.rows.length && input.summaryLines && input.summaryLines.length > 0) {
      y -= 8;
      for (const line of input.summaryLines) {
        if (y <= bottomLimit) break;
        cmds.push("BT", "/F2 9 Tf", `${margin} ${y} Td`, `(${sanitizeAscii(line)}) Tj`, "ET");
        y -= 14;
      }
    }

    pageStreams.push(cmds.join("\n"));
    if (input.rows.length === 0) break;
  }

  // Add page numbers
  const totalPages = pageStreams.length;
  const finalizedStreams = pageStreams.map((stream, idx) => {
    const footer = `BT /F1 8 Tf ${pageWidth - margin - 65} ${margin - 12} Td (Hal. ${idx + 1} / ${totalPages}) Tj ET`;
    return `${stream}\n${footer}`;
  });

  // Assemble PDF objects: 1=Catalog, 2=Pages, 3=Helvetica, 4=Helvetica-Bold, then pairs of Page + Content
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(""); // placeholder for Pages object 2
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");

  let nextId = 5;
  for (const content of finalizedStreams) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageObjIds.push(pageId);

    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`,
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Count ${pageObjIds.length} /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(" ")}] >>\nendobj\n`;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    cursor += bytes.length;
  };

  pushStr("%PDF-1.4\n");
  for (const obj of objects) {
    offsets.push(cursor);
    pushStr(obj);
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i <= objects.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(cursor);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

export function downloadReportPdf(input: PdfReportInput): void {
  const bytes = buildReportPdfBytes(input);
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = input.fileName.endsWith(".pdf") ? input.fileName : `${input.fileName}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
