import { parseStatementLocally } from "../deterministicParser";
import { normalizeAuditData } from "../normalizeAuditData";
import type { ParserProvider, ParserProviderId, ParseStatementInput, ParsedStatementResult } from "../types";
import { geminiProvider } from "./gemini";
import { openaiProvider } from "./openai";
import { anthropicProvider } from "./anthropic";

export const manualProvider: ParserProvider = {
  id: "manual",
  label: "Manual Entry",
  requiresApiKey: false,
  isConfigured: () => true,

  async parseStatement(input: ParseStatementInput): Promise<ParsedStatementResult> {
    const data = normalizeAuditData(input.rawFields ?? {}, {
      source: "manual",
      fieldOverrides: input.rawFields
        ? Object.fromEntries(
            Object.keys(input.rawFields).map((k) => [k, "manual_override" as const])
          )
        : undefined,
    });
    return {
      data,
      confidence: {},
      warnings: data.warnings,
      source: "manual",
      extractedAt: data.extractedAt,
    };
  },
};

export const localProvider: ParserProvider = {
  id: "local",
  label: "Local PDF/Text Extraction",
  requiresApiKey: false,
  isConfigured: () => true,
  parseStatement: parseStatementLocally,
};

const providers: Record<ParserProviderId, ParserProvider> = {
  manual: manualProvider,
  local: localProvider,
  gemini: geminiProvider,
  openai: openaiProvider,
  anthropic: anthropicProvider,
};

export function getParserProvider(id: ParserProviderId): ParserProvider {
  const provider = providers[id];
  if (!provider) {
    throw new Error(`Unknown parser provider: ${id}`);
  }
  return provider;
}

export { geminiProvider, openaiProvider, anthropicProvider };
