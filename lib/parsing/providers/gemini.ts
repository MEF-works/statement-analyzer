import { normalizeAuditData } from "../normalizeAuditData";
import type { ParserProvider, ParseStatementInput, ParsedStatementResult } from "../types";
import { isProviderConfigured } from "../config";

export const geminiProvider: ParserProvider = {
  id: "gemini",
  label: "Google Gemini",
  requiresApiKey: true,
  isConfigured: () => isProviderConfigured("gemini"),

  async parseStatement(input: ParseStatementInput): Promise<ParsedStatementResult> {
    if (!input.fileBase64) {
      throw new Error("PDF file content is required for AI parsing.");
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("Gemini is not configured. Set GEMINI_API_KEY in your environment.");
    }

    const { GoogleGenAI, Type } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey });

    const pdfPart = {
      inlineData: {
        data: input.fileBase64,
        mimeType: input.mimeType || "application/pdf",
      },
    };

    const promptText = `You are an expert merchant services statement analyst. Extract audit-grade financial data from this credit card processing statement.
Return precise values for: merchant name, statement period, gross processing volume, total fees, transaction count, interchange/pass-through fees (if itemized), processor markup (if itemized), Visa/MC/Discover vs Amex volume and transaction splits.
If a field cannot be verified from the document, use null rather than guessing.
Provide a concise professional audit summary of cost structure and optimization opportunities. Do not invent fees.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [pdfPart, { text: promptText }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            merchantName: { type: Type.STRING },
            statementPeriod: { type: Type.STRING },
            grossVolume: { type: Type.NUMBER },
            totalFees: { type: Type.NUMBER },
            transactionCount: { type: Type.INTEGER },
            interchangeFees: { type: Type.NUMBER, nullable: true },
            processorMarkup: { type: Type.NUMBER, nullable: true },
            visaMcDiscoverVolume: { type: Type.NUMBER, nullable: true },
            visaMcDiscoverTx: { type: Type.INTEGER, nullable: true },
            amexVolume: { type: Type.NUMBER, nullable: true },
            amexTx: { type: Type.INTEGER, nullable: true },
            analysisSummary: { type: Type.STRING },
          },
          required: [
            "merchantName",
            "statementPeriod",
            "grossVolume",
            "totalFees",
            "transactionCount",
            "analysisSummary",
          ],
        },
      },
    });

    const textResponse = response.text;
    if (!textResponse) {
      throw new Error("Empty response from Gemini parsing.");
    }

    const parsed = JSON.parse(textResponse.trim());
    const warnings: string[] = ["Values extracted via AI assist — review before client presentation."];

    const data = normalizeAuditData(parsed, {
      source: "gemini",
      existingWarnings: warnings,
    });

    return {
      data,
      confidence: {},
      warnings: data.warnings,
      source: "gemini",
      extractedAt: data.extractedAt,
    };
  },
};
