import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";

export class PdfFontsMissingError extends Error {}

export type ReportPdfInput = {
  studyNumber: number;
  version: number;
  amendmentNote: string | null;
  facilityName: string;
  patientName: string;
  medicalRecordNumber: string;
  dateOfBirth: Date;
  sex: string;
  modality: string;
  bodyPart: string;
  referringPhysician: string | null;
  clinicalIndication: string;
  receivedAt: Date | null;
  technique: string | null;
  findings: string;
  impression: string;
  recommendations: string | null;
  radiologistName: string;
  licenseNumber: string;
  signedAt: Date;
};

const MODALITY_LABELS: Record<string, string> = {
  XRAY: "X-ray",
  CT: "CT",
  MRI: "MRI",
  ULTRASOUND: "Ultrasound",
  MAMMOGRAPHY: "Mammography",
  OTHER: "Other",
};
const SEX_LABELS: Record<string, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
  UNKNOWN: "Unknown",
};

const TIME_ZONE = "Africa/Addis_Ababa";
const TEXT = "#111827";
const MUTED = "#475569";
const RULE = "#cbd5e1";

// Ethiopic blocks: Ethiopic, Supplement, Extended, Extended-A.
const ETHIOPIC_CHAR = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/;
const ETHIOPIC_RUNS = /([\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]+)/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

type Fonts = { regular: Buffer; bold: Buffer; ethiopic: Buffer };
let fontCache: Fonts | undefined;

async function loadFonts(): Promise<Fonts> {
  if (fontCache) return fontCache;
  const dir = process.env.REPORT_FONT_DIR ?? path.join(process.cwd(), "assets", "fonts");
  try {
    const [regular, bold, ethiopic] = await Promise.all([
      readFile(path.join(dir, "NotoSans-Regular.ttf")),
      readFile(path.join(dir, "NotoSans-Bold.ttf")),
      readFile(path.join(dir, "NotoSansEthiopic-Regular.ttf")),
    ]);
    fontCache = { regular, bold, ethiopic };
    return fontCache;
  } catch {
    throw new PdfFontsMissingError(
      `Report fonts not found in ${dir}. Expected NotoSans-Regular.ttf, NotoSans-Bold.ttf and NotoSansEthiopic-Regular.ttf.`,
    );
  }
}

// pdfkit has no automatic font fallback, so text is split into Ethiopic and
// non-Ethiopic runs and each run is drawn with the right font.
function writeMixed(
  doc: PDFKit.PDFDocument,
  text: string,
  base: "Latin" | "LatinBold",
  options: PDFKit.Mixins.TextOptions = {},
): void {
  const parts = text.replace(CONTROL_CHARS, "").split(ETHIOPIC_RUNS).filter((part) => part !== "");
  if (parts.length === 0) return;
  parts.forEach((part, index) => {
    doc
      .font(ETHIOPIC_CHAR.test(part[0]) ? "Ethiopic" : base)
      .text(part, { ...options, continued: index < parts.length - 1 });
  });
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(date);
}

function formatDateOnly(date: Date): string {
  // Dates of birth are calendar dates, stored at UTC midnight.
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(date);
}

export async function buildReportPdf(input: ReportPdfInput): Promise<Buffer> {
  const fonts = await loadFonts();

  const doc = new PDFDocument({
    size: "A4",
    margin: 50,
    bufferPages: true,
    info: {
      Title: `Radiology report - Study #${input.studyNumber}`,
      Author: input.radiologistName,
      Subject: "Radiology report",
      Creator: "TeleRadiology",
    },
  });
  doc.registerFont("Latin", fonts.regular);
  doc.registerFont("LatinBold", fonts.bold);
  doc.registerFont("Ethiopic", fonts.ethiopic);

  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const left = doc.page.margins.left;
  const contentWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  const rule = () => {
    doc.moveTo(left, doc.y).lineTo(left + contentWidth, doc.y).strokeColor(RULE).lineWidth(0.7).stroke();
    doc.moveDown(0.6);
  };
  const ensureSpace = (needed: number) => {
    if (doc.y + needed > doc.page.height - doc.page.margins.bottom) doc.addPage();
  };
  const field = (label: string, value: string) => {
    doc.font("LatinBold").fontSize(9.5).fillColor(MUTED).text(`${label}: `, { continued: true });
    doc.fontSize(9.5).fillColor(TEXT);
    writeMixed(doc, value.trim() || "-", "Latin");
  };
  const section = (title: string, body: string) => {
    ensureSpace(70);
    doc.moveDown(0.8);
    doc.font("LatinBold").fontSize(11).fillColor(TEXT).text(title.toUpperCase());
    doc.moveDown(0.3);
    doc.fontSize(10.5).fillColor(TEXT);
    writeMixed(doc, body, "Latin", { lineGap: 2 });
  };

  // Header
  doc.font("LatinBold").fontSize(18).fillColor(TEXT).text("Radiology Report");
  doc.moveDown(0.2);
  doc
    .font("Latin")
    .fontSize(10)
    .fillColor(MUTED)
    .text(
      `Study #${input.studyNumber}` +
        (input.version > 1 ? `  |  AMENDED REPORT, version ${input.version}` : ""),
    );
  doc.moveDown(0.6);
  rule();

  // Details
  field("Facility", input.facilityName);
  field("Patient", input.patientName);
  field("Record no.", input.medicalRecordNumber);
  field("Date of birth", formatDateOnly(input.dateOfBirth));
  field("Sex", SEX_LABELS[input.sex] ?? input.sex);
  field("Examination", `${MODALITY_LABELS[input.modality] ?? input.modality} - ${input.bodyPart}`);
  if (input.referringPhysician) field("Referring physician", input.referringPhysician);
  if (input.receivedAt) field("Received", formatDateTime(input.receivedAt));
  doc.moveDown(0.4);
  rule();

  if (input.version > 1 && input.amendmentNote) section("Reason for amendment", input.amendmentNote);
  section("Clinical indication", input.clinicalIndication);
  if (input.technique) section("Technique", input.technique);
  section("Findings", input.findings);
  section("Impression", input.impression);
  if (input.recommendations) section("Recommendations", input.recommendations);

  // Signature block (kept together on one page)
  ensureSpace(120);
  doc.moveDown(1.4);
  rule();
  doc.font("Latin").fontSize(9).fillColor(MUTED).text("Electronically signed by");
  doc.moveDown(0.2);
  doc.fontSize(12).fillColor(TEXT);
  writeMixed(doc, input.radiologistName, "LatinBold");
  doc.font("Latin").fontSize(10).fillColor("#334155").text("Radiologist");
  field("License no.", input.licenseNumber);
  field("Signed", `${formatDateTime(input.signedAt)} (${TIME_ZONE})`);

  // Footer on every page. The bottom margin is zeroed while drawing it,
  // otherwise pdfkit would add a blank page for text below the margin.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const margins = doc.page.margins;
    const bottom = margins.bottom;
    margins.bottom = 0;
    doc
      .font("Latin")
      .fontSize(8)
      .fillColor(MUTED)
      .text(
        `Study #${input.studyNumber} | Report version ${input.version} | Page ${i - range.start + 1} of ${range.count} | Confidential medical document`,
        margins.left,
        doc.page.height - 38,
        { width: contentWidth, align: "center", lineBreak: false },
      );
    margins.bottom = bottom;
  }

  doc.end();
  return finished;
}