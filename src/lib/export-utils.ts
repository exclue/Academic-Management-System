"use client";

import { toProtectedFileUrl } from "@/lib/file-url";

export interface SingleReportExportData {
  id: string;
  title: string;
  categoryLabel: string;
  statusLabel: string;
  reporterName: string;
  reporterMeta: string;
  classroomName?: string | null;
  createdAtLabel: string;
  description: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  adminResponse?: string | null;
  respondedAtLabel?: string | null;
}

function sanitizeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = sanitizeFileName(fileName);
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 500);
}

export async function exportRowsToExcel(
  rows: Record<string, string | number>[],
  sheetName: string,
  fileName: string
) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const arrayBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const blob = new Blob([arrayBuf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerBlobDownload(blob, fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`);
}

export async function exportTableToPdf(params: {
  title: string;
  subtitle?: string;
  head: string[][];
  body: string[][];
  fileName: string;
}) {
  const jspdfModule = await import("jspdf");
  const JsPDF = jspdfModule.jsPDF ?? jspdfModule.default;
  const autoTableModule = await import("jspdf-autotable");
  const autoTable = autoTableModule.default ?? autoTableModule.autoTable;

  const doc = new JsPDF({ orientation: "landscape" });
  doc.setFontSize(13);
  doc.text(params.title, 14, 15);
  let startY = 21;
  if (params.subtitle) {
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(params.subtitle, 14, 21);
    startY = 27;
  }

  autoTable(doc, {
    head: params.head,
    body: params.body,
    startY,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [77, 107, 87] },
  });

  const blob = doc.output("blob");
  triggerBlobDownload(
    blob,
    params.fileName.endsWith(".pdf") ? params.fileName : `${params.fileName}.pdf`
  );
}

async function fetchImageAsDataUrl(
  url: string
): Promise<{ dataUrl: string; format: "PNG" | "JPEG" } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return null;

    // Convert any raster image (including webp) cleanly to JPEG data URL via canvas
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = "anonymous";
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objUrl;
      });
      const canvas = document.createElement("canvas");
      const maxDim = 1000;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.85),
        format: "JPEG",
      };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

export async function exportSingleReportToPdf(report: SingleReportExportData) {
  const jspdfModule = await import("jspdf");
  const JsPDF = jspdfModule.jsPDF ?? jspdfModule.default;
  const autoTableModule = await import("jspdf-autotable");
  const autoTable = autoTableModule.default ?? autoTableModule.autoTable;

  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  doc.setFontSize(14);
  doc.setTextColor(41, 43, 42);
  doc.text("LAPORAN SEKOLAH & BIMBINGAN KONSELING", 14, 18);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text("Academic Management System — Dokumen Laporan Individu", 14, 24);

  autoTable(doc, {
    startY: 30,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: "bold", fillColor: [243, 241, 234] },
      1: { cellWidth: 140 },
    },
    body: [
      ["ID Laporan", report.id],
      ["Tanggal Lapor", report.createdAtLabel],
      ["Pelapor", `${report.reporterName} (${report.reporterMeta})`],
      ...(report.classroomName ? [["Kelas", report.classroomName]] : []),
      ["Kategori", report.categoryLabel],
      ["Status", report.statusLabel],
      ["Judul Laporan", report.title],
    ],
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 95;

  let cursorY = tableEndY + 8;
  doc.setFontSize(10);
  doc.setTextColor(41, 43, 42);
  doc.text("Isi / Uraian Laporan:", 14, cursorY);
  cursorY += 5;

  doc.setFontSize(9.5);
  doc.setTextColor(60);
  const descLines = doc.splitTextToSize(report.description, 182) as string[];
  doc.text(descLines, 14, cursorY);
  cursorY += descLines.length * 4.8 + 6;

  if (report.adminResponse) {
    if (cursorY > 250) {
      doc.addPage();
      cursorY = 20;
    }
    doc.setFontSize(10);
    doc.setTextColor(43, 89, 55);
    doc.text(
      `Tanggapan Sekolah / BK${report.respondedAtLabel ? ` (${report.respondedAtLabel})` : ""}:`,
      14,
      cursorY
    );
    cursorY += 5;
    doc.setFontSize(9.5);
    doc.setTextColor(50);
    const respLines = doc.splitTextToSize(report.adminResponse, 182) as string[];
    doc.text(respLines, 14, cursorY);
    cursorY += respLines.length * 4.8 + 6;
  }

  if (report.attachmentUrl) {
    const imgData = await fetchImageAsDataUrl(
      toProtectedFileUrl(report.attachmentUrl)
    );
    if (imgData) {
      if (cursorY > 195) {
        doc.addPage();
        cursorY = 20;
      }
      doc.setFontSize(10);
      doc.setTextColor(41, 43, 42);
      doc.text("Lampiran Foto Bukti:", 14, cursorY);
      cursorY += 4;
      doc.addImage(imgData.dataUrl, imgData.format, 14, cursorY, 85, 60);
    }
  }

  const blob = doc.output("blob");
  triggerBlobDownload(blob, `Laporan-${report.title.slice(0, 32)}-${report.id.slice(-6)}.pdf`);
}

export async function exportSingleReportToWord(report: SingleReportExportData) {
  let embeddedImgTag = "";
  if (report.attachmentUrl) {
    const imgData = await fetchImageAsDataUrl(
      toProtectedFileUrl(report.attachmentUrl)
    );
    if (imgData) {
      embeddedImgTag = `<p><strong>Lampiran Foto Bukti:</strong></p><p><img src="${imgData.dataUrl}" style="max-width:460px;height:auto;border:1px solid #ccc;" /></p>`;
    } else {
      embeddedImgTag = `<p><strong>Lampiran Foto Bukti:</strong> ${escapeHtml(report.attachmentName ?? report.attachmentUrl)}</p>`;
    }
  }

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)}</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; color: #292B2A; line-height: 1.5; }
    h1 { font-size: 16pt; margin-bottom: 4px; color: #2B5937; }
    .sub { font-size: 9.5pt; color: #666; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 10.5pt; }
    td { border: 1px solid #d4d0c7; padding: 6px 10px; vertical-align: top; }
    td.label { width: 170px; font-weight: bold; background: #f3f1ea; }
    .box { border: 1px solid #d4d0c7; padding: 10px 12px; background: #fcfbf8; margin-bottom: 14px; }
    .resp { border: 1px solid #c2dec8; padding: 10px 12px; background: #e4efe6; margin-bottom: 14px; }
  </style>
</head>
<body>
  <h1>LAPORAN SEKOLAH &amp; BIMBINGAN KONSELING</h1>
  <div class="sub">Academic Management System &mdash; Dokumen Laporan Individu</div>
  <table>
    <tr><td class="label">ID Laporan</td><td>${escapeHtml(report.id)}</td></tr>
    <tr><td class="label">Tanggal Lapor</td><td>${escapeHtml(report.createdAtLabel)}</td></tr>
    <tr><td class="label">Pelapor</td><td>${escapeHtml(report.reporterName)} (${escapeHtml(report.reporterMeta)})</td></tr>
    ${report.classroomName ? `<tr><td class="label">Kelas</td><td>${escapeHtml(report.classroomName)}</td></tr>` : ""}
    <tr><td class="label">Kategori</td><td>${escapeHtml(report.categoryLabel)}</td></tr>
    <tr><td class="label">Status</td><td>${escapeHtml(report.statusLabel)}</td></tr>
    <tr><td class="label">Judul</td><td><strong>${escapeHtml(report.title)}</strong></td></tr>
  </table>
  <div class="box">
    <p><strong>Uraian / Isi Laporan:</strong></p>
    <p>${escapeHtml(report.description).replace(/\r?\n/g, "<br/>")}</p>
  </div>
  ${
    report.adminResponse
      ? `<div class="resp">
    <p><strong>Tanggapan Sekolah / BK${report.respondedAtLabel ? ` (${escapeHtml(report.respondedAtLabel)})` : ""}:</strong></p>
    <p>${escapeHtml(report.adminResponse).replace(/\r?\n/g, "<br/>")}</p>
  </div>`
      : ""
  }
  ${embeddedImgTag}
</body>
</html>`;

  const blob = new Blob(["\ufeff", html], {
    type: "application/msword;charset=utf-8",
  });
  triggerBlobDownload(
    blob,
    `Laporan-${report.title.slice(0, 32)}-${report.id.slice(-6)}.doc`
  );
}
