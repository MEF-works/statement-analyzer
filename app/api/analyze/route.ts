import { NextRequest, NextResponse } from "next/server";
import {
  getAvailableProviders,
  getConfiguredAiProviders,
  MAX_UPLOAD_BYTES,
  PRIVACY_NOTICE,
} from "@/lib/parsing/config";
import { getParserProvider } from "@/lib/parsing/providers";
import type { ParserProviderId } from "@/lib/parsing/types";

export async function GET() {
  const providers = getAvailableProviders();
  const aiProviders = getConfiguredAiProviders();

  return NextResponse.json({
    providers,
    aiProviders: aiProviders.map((p) => p.id),
    privacyNotice: PRIVACY_NOTICE,
    defaultMode: "manual",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      fileBase64,
      fileName,
      mimeType,
      provider = "local",
      rawFields,
    } = body as {
      fileBase64?: string;
      fileName?: string;
      mimeType?: string;
      provider?: ParserProviderId;
      rawFields?: Record<string, unknown>;
    };

    const parserProvider = getParserProvider(provider);

    if (parserProvider.requiresApiKey && !parserProvider.isConfigured()) {
      return NextResponse.json(
        {
          error: `${parserProvider.label} is not configured. Add the required API key to your server environment.`,
          code: "PROVIDER_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    if (provider !== "manual" && fileBase64) {
      const mime = mimeType || "application/pdf";
      if (mime !== "application/pdf") {
        return NextResponse.json(
          { error: "Only PDF files are supported.", code: "INVALID_MIME" },
          { status: 400 }
        );
      }

      const byteLength = Buffer.byteLength(fileBase64, "base64");
      if (byteLength > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            error: `File exceeds maximum size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`,
            code: "FILE_TOO_LARGE",
          },
          { status: 400 }
        );
      }
    }

    if (provider === "manual" && !rawFields) {
      return NextResponse.json(
        { error: "Manual mode requires rawFields in the request body.", code: "MISSING_FIELDS" },
        { status: 400 }
      );
    }

    const result = await parserProvider.parseStatement({
      fileBase64,
      fileName,
      mimeType,
      rawFields,
    });

    return NextResponse.json({
      ...result.data,
      confidence: result.confidence,
      parseWarnings: result.warnings,
      rawTextPreview: result.rawTextPreview,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to parse processing statement.";
    console.error("Statement analysis error:", message);
    return NextResponse.json({ error: message, code: "PARSE_FAILED" }, { status: 500 });
  }
}
