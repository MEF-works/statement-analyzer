import type {
  AuditFieldKey,
  AuditFields,
  FieldConfidence,
  FieldStatus,
  NormalizeOptions,
  NormalizedAuditData,
  ParseSource,
  RawParsedFields,
} from "./types";

const NUMERIC_FIELDS: AuditFieldKey[] = [
  "grossVolume",
  "totalFees",
  "transactionCount",
  "interchangeFees",
  "processorMarkup",
  "visaMcDiscoverVolume",
  "visaMcDiscoverTx",
  "amexVolume",
  "amexTx",
];

const DEFAULT_EST_INTERCHANGE_PERCENT = 1.9;
const DEFAULT_EST_VISA_MC_SPLIT = 85;

export function parseCurrencyValue(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return value;
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[$,%\s]/g, "").replace(/,/g, "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed)) return null;
    return parsed;
  }
  return null;
}

export function safeNumber(value: unknown, fallback = 0): number {
  const parsed = parseCurrencyValue(value);
  if (parsed === null) return fallback;
  return parsed;
}

export function safeInteger(value: unknown, fallback = 0): number {
  const parsed = safeNumber(value, fallback);
  return Math.max(0, Math.round(parsed));
}

function resolveStatus(
  field: AuditFieldKey,
  hasValue: boolean,
  confidence?: Partial<Record<AuditFieldKey, FieldConfidence>>,
  overrides?: Partial<Record<AuditFieldKey, FieldStatus>>
): FieldStatus {
  if (overrides?.[field]) return overrides[field]!;
  const fieldConfidence = confidence?.[field];
  if (fieldConfidence?.status) return fieldConfidence.status;
  if (hasValue) return "verified";
  return "missing";
}

export function normalizeAuditData(
  raw: RawParsedFields,
  options: NormalizeOptions = {}
): NormalizedAuditData {
  const estInterchangePercent =
    options.estInterchangePercent ?? DEFAULT_EST_INTERCHANGE_PERCENT;
  const estVisaMcDiscSplit =
    options.estVisaMcDiscSplit ?? DEFAULT_EST_VISA_MC_SPLIT;
  const source: ParseSource = options.source ?? "manual";
  const warnings = [...(options.existingWarnings ?? [])];

  const merchantName = (raw.merchantName ?? "").toString().trim() || "Unnamed Merchant";
  const statementPeriod =
    (raw.statementPeriod ?? "").toString().trim() || "Statement period not specified";

  let grossVolume = safeNumber(raw.grossVolume, 0);
  if (grossVolume < 0) {
    warnings.push("Gross volume was negative and was set to 0.");
    grossVolume = 0;
  }

  let totalFees = safeNumber(raw.totalFees, 0);
  if (totalFees < 0) {
    warnings.push("Total fees were negative and were set to 0.");
    totalFees = 0;
  }

  let transactionCount = safeInteger(raw.transactionCount, 0);
  if (transactionCount < 1) {
    if (grossVolume > 0 || totalFees > 0) {
      warnings.push("Transaction count was missing or zero; defaulting to 1 for rate calculations.");
    }
    transactionCount = 1;
  }

  const interchangeProvided = parseCurrencyValue(raw.interchangeFees);
  let interchangeFees = interchangeProvided ?? 0;
  let interchangeEstimated = interchangeProvided === null;
  if (interchangeEstimated && grossVolume > 0) {
    interchangeFees = grossVolume * (estInterchangePercent / 100);
    warnings.push(
      `Interchange cost estimated at ${estInterchangePercent.toFixed(1)}% of gross volume.`
    );
  }

  const markupProvided = parseCurrencyValue(raw.processorMarkup);
  let processorMarkup = markupProvided ?? 0;
  let markupEstimated = markupProvided === null;
  if (markupEstimated && totalFees > 0) {
    processorMarkup = Math.max(0, totalFees - interchangeFees);
    if (processorMarkup > 0) {
      warnings.push("Processor markup derived from total fees minus interchange estimate.");
    }
  }

  const vmdVolProvided = parseCurrencyValue(raw.visaMcDiscoverVolume);
  const vmdTxProvided = parseCurrencyValue(raw.visaMcDiscoverTx);
  const amexVolProvided = parseCurrencyValue(raw.amexVolume);
  const amexTxProvided = parseCurrencyValue(raw.amexTx);

  let visaMcDiscoverVolume = vmdVolProvided ?? 0;
  let visaMcDiscoverTx = vmdTxProvided !== null ? safeInteger(vmdTxProvided) : 0;
  let amexVolume = amexVolProvided ?? 0;
  let amexTx = amexTxProvided !== null ? safeInteger(amexTxProvided) : 0;

  const brandSplitEstimated =
    vmdVolProvided === null || vmdTxProvided === null || amexVolProvided === null || amexTxProvided === null;

  if (brandSplitEstimated && grossVolume > 0) {
    const splitRatio = estVisaMcDiscSplit / 100;
    if (vmdVolProvided === null) {
      visaMcDiscoverVolume = grossVolume * splitRatio;
    }
    if (amexVolProvided === null) {
      amexVolume = grossVolume * (1 - splitRatio);
    }
    if (vmdTxProvided === null) {
      visaMcDiscoverTx = Math.max(1, Math.round(transactionCount * splitRatio));
    }
    if (amexTxProvided === null) {
      amexTx = Math.max(0, transactionCount - visaMcDiscoverTx);
    }
    warnings.push(
      `Card brand volume split estimated using ${estVisaMcDiscSplit}% Visa/MC/Discover assumption.`
    );
  }

  const analysisSummary =
    (raw.analysisSummary ?? "").toString().trim() ||
    "No audit observations entered. Review statement fees, markup, and card-brand mix before presenting savings estimates.";

  const fieldStatus = {} as Record<AuditFieldKey, FieldStatus>;

  fieldStatus.merchantName = resolveStatus(
    "merchantName",
    Boolean(raw.merchantName),
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.statementPeriod = resolveStatus(
    "statementPeriod",
    Boolean(raw.statementPeriod),
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.grossVolume = resolveStatus(
    "grossVolume",
    parseCurrencyValue(raw.grossVolume) !== null && grossVolume > 0,
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.totalFees = resolveStatus(
    "totalFees",
    parseCurrencyValue(raw.totalFees) !== null && totalFees > 0,
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.transactionCount = resolveStatus(
    "transactionCount",
    parseCurrencyValue(raw.transactionCount) !== null && safeInteger(raw.transactionCount) >= 1,
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.interchangeFees = interchangeEstimated
    ? "estimated"
    : resolveStatus("interchangeFees", interchangeProvided !== null, options.confidence, options.fieldOverrides);
  fieldStatus.processorMarkup = markupEstimated
    ? "estimated"
    : resolveStatus("processorMarkup", markupProvided !== null, options.confidence, options.fieldOverrides);
  fieldStatus.visaMcDiscoverVolume = vmdVolProvided === null ? "estimated" : resolveStatus(
    "visaMcDiscoverVolume",
    vmdVolProvided !== null,
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.visaMcDiscoverTx = vmdTxProvided === null ? "estimated" : resolveStatus(
    "visaMcDiscoverTx",
    vmdTxProvided !== null,
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.amexVolume = amexVolProvided === null ? "estimated" : resolveStatus(
    "amexVolume",
    amexVolProvided !== null,
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.amexTx = amexTxProvided === null ? "estimated" : resolveStatus(
    "amexTx",
    amexTxProvided !== null,
    options.confidence,
    options.fieldOverrides
  );
  fieldStatus.analysisSummary = resolveStatus(
    "analysisSummary",
    Boolean(raw.analysisSummary),
    options.confidence,
    options.fieldOverrides
  );

  const data: AuditFields = {
    merchantName,
    statementPeriod,
    grossVolume,
    totalFees,
    transactionCount,
    interchangeFees,
    processorMarkup,
    visaMcDiscoverVolume,
    visaMcDiscoverTx,
    amexVolume,
    amexTx,
    analysisSummary,
  };

  return {
    ...data,
    fieldStatus,
    warnings: [...new Set(warnings)],
    source,
    rawTextPreview: options.rawTextPreview,
    extractedAt: new Date().toISOString(),
  };
}

export function hasActiveAudit(audit: NormalizedAuditData): boolean {
  return audit.grossVolume > 0 && audit.totalFees >= 0 && audit.merchantName.length > 0;
}

export function allValuesVerified(audit: NormalizedAuditData): boolean {
  return Object.values(audit.fieldStatus).every((s) => s === "verified" || s === "manual_override");
}

export function hasEstimatedFields(audit: NormalizedAuditData): boolean {
  return Object.values(audit.fieldStatus).some((s) => s === "estimated" || s === "missing");
}
