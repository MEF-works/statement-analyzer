import { normalizeAuditData } from "./normalizeAuditData";
import { parseCurrencyValue } from "./normalizeAuditData";
import type {
  AuditFieldKey,
  FieldConfidence,
  ParsedStatementResult,
  ParseStatementInput,
} from "./types";

const DOLLAR_PATTERN = /\$\s*([\d,]+\.?\d*)/g;
const PERCENT_PATTERN = /([\d.]+)\s*%/g;

function extractDollarAmounts(text: string): number[] {
  const amounts: number[] = [];
  let match: RegExpExecArray | null;
  const pattern = new RegExp(DOLLAR_PATTERN.source, "g");
  while ((match = pattern.exec(text)) !== null) {
    const value = parseCurrencyValue(match[1]);
    if (value !== null && value > 0) amounts.push(value);
  }
  return amounts;
}

function findLabeledAmount(text: string, labels: RegExp[]): number | null {
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    for (const label of labels) {
      if (label.test(line)) {
        const amounts = extractDollarAmounts(line);
        if (amounts.length > 0) return amounts[amounts.length - 1];
      }
    }
  }
  return null;
}

function findLabeledCount(text: string, labels: RegExp[]): number | null {
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    for (const label of labels) {
      if (label.test(line)) {
        const countMatch = line.match(/([\d,]+)\s*(?:transactions?|sales|count|items)?/i);
        if (countMatch) {
          const value = parseCurrencyValue(countMatch[1]);
          if (value !== null) return Math.round(value);
        }
      }
    }
  }
  return null;
}

function extractMerchantName(text: string): string | null {
  const patterns = [
    /merchant\s*(?:name)?[:\s]+(.+)/i,
    /dba[:\s]+(.+)/i,
    /business\s*name[:\s]+(.+)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const name = match[1].trim().split(/\r?\n/)[0].trim();
      if (name.length > 2 && name.length < 120) return name;
    }
  }
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 3);
  return firstLine?.trim().slice(0, 80) ?? null;
}

function extractStatementPeriod(text: string): string | null {
  const patterns = [
    /statement\s*period[:\s]+(.+)/i,
    /billing\s*period[:\s]+(.+)/i,
    /for\s*period[:\s]+(.+)/i,
    /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4})/i,
    /(\d{1,2}\/\d{1,2}\/\d{2,4}\s*[-–]\s*\d{1,2}\/\d{1,2}\/\d{2,4})/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      return match[1].trim().split(/\r?\n/)[0].trim().slice(0, 60);
    }
  }
  return null;
}

export function parseTextDeterministically(text: string): {
  fields: Record<string, unknown>;
  confidence: Partial<Record<AuditFieldKey, FieldConfidence>>;
  warnings: string[];
} {
  const warnings: string[] = [];
  const confidence: Partial<Record<AuditFieldKey, FieldConfidence>> = {};

  if (!text || text.trim().length < 20) {
    warnings.push("Insufficient text extracted from PDF. Use Manual Entry or AI Assist for scanned documents.");
    return { fields: {}, confidence, warnings };
  }

  const grossVolume =
    findLabeledAmount(text, [
      /gross\s+(?:processing\s+)?volume/i,
      /total\s+(?:card\s+)?volume/i,
      /sales\s+volume/i,
      /total\s+amount\s+processed/i,
    ]) ?? null;

  const totalFees =
    findLabeledAmount(text, [
      /total\s+fees/i,
      /fees\s+charged/i,
      /total\s+charges/i,
      /processing\s+fees/i,
      /total\s+due/i,
    ]) ?? null;

  const transactionCount =
    findLabeledCount(text, [
      /transaction\s+count/i,
      /total\s+transactions/i,
      /number\s+of\s+transactions/i,
      /settled\s+transactions/i,
    ]) ?? null;

  const interchangeFees =
    findLabeledAmount(text, [
      /interchange/i,
      /pass[- ]?through/i,
      /card\s+association/i,
      /network\s+fees/i,
    ]) ?? null;

  const processorMarkup =
    findLabeledAmount(text, [
      /processor\s+markup/i,
      /discount\s+fees/i,
      /margin/i,
      /markup/i,
    ]) ?? null;

  const visaMcDiscoverVolume =
    findLabeledAmount(text, [
      /visa/i,
      /mastercard/i,
      /discover/i,
      /v\/m\/d/i,
    ]) ?? null;

  const amexVolume =
    findLabeledAmount(text, [/american\s+express/i, /\bamex\b/i]) ?? null;

  const merchantName = extractMerchantName(text);
  const statementPeriod = extractStatementPeriod(text);

  const setConfidence = (
    field: AuditFieldKey,
    value: unknown,
    threshold = 0.6
  ) => {
    if (value !== null && value !== undefined && value !== "") {
      confidence[field] = { status: "verified", confidence: threshold };
    }
  };

  setConfidence("grossVolume", grossVolume, 0.7);
  setConfidence("totalFees", totalFees, 0.7);
  setConfidence("transactionCount", transactionCount, 0.65);
  setConfidence("interchangeFees", interchangeFees, 0.55);
  setConfidence("processorMarkup", processorMarkup, 0.5);
  setConfidence("visaMcDiscoverVolume", visaMcDiscoverVolume, 0.45);
  setConfidence("amexVolume", amexVolume, 0.45);
  setConfidence("merchantName", merchantName, 0.4);
  setConfidence("statementPeriod", statementPeriod, 0.5);

  const extractedCount = [
    grossVolume,
    totalFees,
    transactionCount,
    interchangeFees,
    merchantName,
  ].filter((v) => v !== null).length;

  if (extractedCount === 0) {
    warnings.push(
      "Local extraction could not confidently identify statement fields. Review and complete values manually."
    );
  } else if (extractedCount < 3) {
    warnings.push(
      "Local extraction found limited fields. Remaining values will be estimated or require manual entry."
    );
  }

  if (!interchangeFees) {
    warnings.push("Interchange fees not found in PDF text; will be estimated during normalization.");
  }

  return {
    fields: {
      merchantName,
      statementPeriod,
      grossVolume,
      totalFees,
      transactionCount,
      interchangeFees,
      processorMarkup,
      visaMcDiscoverVolume,
      amexVolume,
    },
    confidence,
    warnings,
  };
}

export async function extractPdfText(buffer: Buffer): Promise<string> {
  try {
    // pdf-parse is loaded dynamically to avoid bundling issues in edge contexts
    const pdfParse = (await import("pdf-parse")).default;
    const result = await pdfParse(buffer);
    return result.text ?? "";
  } catch {
    return "";
  }
}

export async function parseStatementLocally(
  input: ParseStatementInput
): Promise<ParsedStatementResult> {
  const warnings: string[] = [];

  if (!input.fileBase64) {
    return {
      data: normalizeAuditData({}, { source: "local", existingWarnings: ["No PDF file provided."] }),
      confidence: {},
      warnings: ["No PDF file provided."],
      source: "local",
      extractedAt: new Date().toISOString(),
    };
  }

  let text = "";
  try {
    const buffer = Buffer.from(input.fileBase64, "base64");
    text = await extractPdfText(buffer);
  } catch {
    warnings.push("Failed to read PDF file. The document may be corrupted or password-protected.");
  }

  const { fields, confidence, warnings: parseWarnings } = parseTextDeterministically(text);
  warnings.push(...parseWarnings);

  const data = normalizeAuditData(fields, {
    source: "local",
    confidence,
    existingWarnings: warnings,
    rawTextPreview: text.slice(0, 500),
  });

  return {
    data,
    confidence,
    warnings: data.warnings,
    source: "local",
    rawTextPreview: text.slice(0, 500),
    extractedAt: data.extractedAt,
  };
}
