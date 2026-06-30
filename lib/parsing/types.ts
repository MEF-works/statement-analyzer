export type FieldStatus = "verified" | "estimated" | "missing" | "manual_override";

export type ParseSource = "manual" | "local" | "gemini" | "openai" | "anthropic";

export type ParserMode = "manual" | "local" | "ai";

export type ParserProviderId = "manual" | "local" | "gemini" | "openai" | "anthropic";

export interface AuditFields {
  merchantName: string;
  statementPeriod: string;
  grossVolume: number;
  totalFees: number;
  transactionCount: number;
  interchangeFees: number;
  processorMarkup: number;
  visaMcDiscoverVolume: number;
  visaMcDiscoverTx: number;
  amexVolume: number;
  amexTx: number;
  analysisSummary: string;
}

export type AuditFieldKey = keyof AuditFields;

export interface NormalizedAuditData extends AuditFields {
  fieldStatus: Record<AuditFieldKey, FieldStatus>;
  warnings: string[];
  source: ParseSource;
  rawTextPreview?: string;
  extractedAt: string;
}

export interface FieldConfidence {
  status: FieldStatus;
  confidence: number;
}

export interface RawParsedFields {
  merchantName?: string | null;
  statementPeriod?: string | null;
  grossVolume?: number | string | null;
  totalFees?: number | string | null;
  transactionCount?: number | string | null;
  interchangeFees?: number | string | null;
  processorMarkup?: number | string | null;
  visaMcDiscoverVolume?: number | string | null;
  visaMcDiscoverTx?: number | string | null;
  amexVolume?: number | string | null;
  amexTx?: number | string | null;
  analysisSummary?: string | null;
}

export interface ParsedStatementResult {
  data: NormalizedAuditData;
  confidence: Partial<Record<AuditFieldKey, FieldConfidence>>;
  warnings: string[];
  source: ParseSource;
  rawTextPreview?: string;
  extractedAt: string;
}

export interface ParseStatementInput {
  fileBase64?: string;
  fileName?: string;
  mimeType?: string;
  rawFields?: RawParsedFields;
}

export interface ParserProvider {
  id: ParserProviderId;
  label: string;
  requiresApiKey: boolean;
  isConfigured: () => boolean;
  parseStatement: (input: ParseStatementInput) => Promise<ParsedStatementResult>;
}

export interface NormalizeOptions {
  source?: ParseSource;
  estInterchangePercent?: number;
  estVisaMcDiscSplit?: number;
  fieldOverrides?: Partial<Record<AuditFieldKey, FieldStatus>>;
  existingWarnings?: string[];
  rawTextPreview?: string;
  confidence?: Partial<Record<AuditFieldKey, FieldConfidence>>;
}
