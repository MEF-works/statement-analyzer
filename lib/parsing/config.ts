import type { ParserMode, ParserProviderId } from "./types";

export interface ProviderInfo {
  id: ParserProviderId;
  label: string;
  requiresApiKey: boolean;
  configured: boolean;
  mode: ParserMode;
}

export function isProviderConfigured(id: ParserProviderId): boolean {
  switch (id) {
    case "manual":
    case "local":
      return true;
    case "gemini":
      return Boolean(process.env.GEMINI_API_KEY?.trim());
    case "openai":
      return Boolean(process.env.OPENAI_API_KEY?.trim());
    case "anthropic":
      return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
    default:
      return false;
  }
}

export function getDefaultParserProvider(): ParserProviderId {
  const env = (process.env.PARSER_PROVIDER ?? "manual").toLowerCase() as ParserProviderId;
  if (env === "manual" || env === "local") return env;
  if (isProviderConfigured(env)) return env;
  return "manual";
}

export function getAvailableProviders(): ProviderInfo[] {
  return [
    {
      id: "manual",
      label: "Manual Entry",
      requiresApiKey: false,
      configured: true,
      mode: "manual",
    },
    {
      id: "local",
      label: "Local PDF/Text Extraction",
      requiresApiKey: false,
      configured: true,
      mode: "local",
    },
    {
      id: "gemini",
      label: "Google Gemini",
      requiresApiKey: true,
      configured: isProviderConfigured("gemini"),
      mode: "ai",
    },
    {
      id: "openai",
      label: "OpenAI",
      requiresApiKey: true,
      configured: isProviderConfigured("openai"),
      mode: "ai",
    },
    {
      id: "anthropic",
      label: "Anthropic Claude",
      requiresApiKey: true,
      configured: isProviderConfigured("anthropic"),
      mode: "ai",
    },
  ];
}

export function getConfiguredAiProviders(): ProviderInfo[] {
  return getAvailableProviders().filter((p) => p.mode === "ai" && p.configured);
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const COMPLIANCE_DISCLAIMER =
  "Surcharging availability depends on card brand rules, state law, merchant category, processor configuration, checkout disclosure, and receipt disclosure. Debit and prepaid cards must not be surcharged. This tool provides an estimate and is not legal or compliance advice.";

export const PRIVACY_NOTICE =
  "Automated AI parsing sends statement data to the selected AI provider for extraction. Use Manual Entry or Local Extraction for sensitive or restricted statements.";
