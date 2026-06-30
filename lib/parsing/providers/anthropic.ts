import type { ParserProvider, ParseStatementInput, ParsedStatementResult } from "../types";
import { isProviderConfigured } from "../config";

/**
 * Anthropic provider stub.
 * Implementation path: use the Anthropic SDK with a document-capable model,
 * send extracted PDF text or document content, and map the JSON response through normalizeAuditData.
 */
export const anthropicProvider: ParserProvider = {
  id: "anthropic",
  label: "Anthropic Claude",
  requiresApiKey: true,
  isConfigured: () => isProviderConfigured("anthropic"),

  async parseStatement(_input: ParseStatementInput): Promise<ParsedStatementResult> {
    if (!isProviderConfigured("anthropic")) {
      throw new Error(
        "Anthropic provider is not configured. Set ANTHROPIC_API_KEY in your environment to enable this provider."
      );
    }
    throw new Error(
      "Anthropic statement parsing is not yet implemented. Use Gemini, Local Extraction, or Manual Entry."
    );
  },
};
