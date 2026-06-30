import type { ParserProvider, ParseStatementInput, ParsedStatementResult } from "../types";
import { isProviderConfigured } from "../config";

/**
 * OpenAI provider stub.
 * Implementation path: use the OpenAI SDK with a vision/document-capable model,
 * send the PDF as base64 or extracted text, and map the JSON response through normalizeAuditData.
 */
export const openaiProvider: ParserProvider = {
  id: "openai",
  label: "OpenAI",
  requiresApiKey: true,
  isConfigured: () => isProviderConfigured("openai"),

  async parseStatement(_input: ParseStatementInput): Promise<ParsedStatementResult> {
    if (!isProviderConfigured("openai")) {
      throw new Error(
        "OpenAI provider is not configured. Set OPENAI_API_KEY in your environment to enable this provider."
      );
    }
    throw new Error(
      "OpenAI statement parsing is not yet implemented. Use Gemini, Local Extraction, or Manual Entry."
    );
  },
};
