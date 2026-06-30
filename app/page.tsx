"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  FileText,
  Upload,
  Sliders,
  DollarSign,
  TrendingDown,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Printer,
  FileDown,
  Info,
  Shield,
  ClipboardCheck,
  Database,
} from "lucide-react";
import { STREAMLIT_SCRIPT_CONTENT } from "@/lib/streamlit_script";
import { DEMO_AUDIT_DATA, createEmptyAudit } from "@/lib/demoData";
import { buildProposalReportHtml } from "@/lib/export/buildReport";
import { COMPLIANCE_DISCLAIMER, PRIVACY_NOTICE } from "@/lib/parsing/config";
import { hasActiveAudit, hasEstimatedFields, normalizeAuditData } from "@/lib/parsing/normalizeAuditData";
import type { NormalizedAuditData, ParserMode, ParserProviderId } from "@/lib/parsing/types";
import { computeProposal, formatCurrency, formatPercent } from "@/lib/proposal/engine";

interface ProviderInfo {
  id: ParserProviderId;
  label: string;
  requiresApiKey: boolean;
  configured: boolean;
  mode: ParserMode;
}

const STATUS_BADGE: Record<string, string> = {
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  estimated: "bg-amber-50 text-amber-700 border-amber-200",
  missing: "bg-red-50 text-red-600 border-red-200",
  manual_override: "bg-blue-50 text-blue-700 border-blue-200",
};

export default function Home() {
  const [vmdMarkupPercent, setVmdMarkupPercent] = useState(0.05);
  const [vmdPerTx, setVmdPerTx] = useState(0.05);
  const [amexMarkupPercent, setAmexMarkupPercent] = useState(0.15);
  const [amexPerTx, setAmexPerTx] = useState(0.10);
  const [surchargePercent, setSurchargePercent] = useState(3.5);
  const [monthlyGatewayFee, setMonthlyGatewayFee] = useState(49.0);
  const [zeroFeePerTx, setZeroFeePerTx] = useState(0.10);
  const [estInterchangePercent, setEstInterchangePercent] = useState(1.9);
  const [estVisaMcDiscSplit, setEstVisaMcDiscSplit] = useState(85);

  const [audit, setAudit] = useState<NormalizedAuditData>(createEmptyAudit());
  const [parserMode, setParserMode] = useState<ParserMode>("manual");
  const [aiProvider, setAiProvider] = useState<ParserProviderId>("gemini");
  const [availableProviders, setAvailableProviders] = useState<ProviderInfo[]>([]);
  const [aiConsent, setAiConsent] = useState(false);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [preparedBy, setPreparedBy] = useState("Kurv");

  const [isParsing, setIsParsing] = useState(false);
  const [parsingError, setParsingError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);

  const [manualName, setManualName] = useState("");
  const [manualPeriod, setManualPeriod] = useState("");
  const [manualVolume, setManualVolume] = useState(0);
  const [manualFees, setManualFees] = useState(0);
  const [manualTx, setManualTx] = useState(0);
  const [manualVmdVol, setManualVmdVol] = useState(0);
  const [manualVmdTx, setManualVmdTx] = useState(0);
  const [manualAmexVol, setManualAmexVol] = useState(0);
  const [manualAmexTx, setManualAmexTx] = useState(0);
  const [manualIc, setManualIc] = useState(0);
  const [manualMarkup, setManualMarkup] = useState(0);
  const [manualSummary, setManualSummary] = useState("");

  useEffect(() => {
    fetch("/api/analyze")
      .then((r) => r.json())
      .then((data) => {
        setAvailableProviders(data.providers ?? []);
        const configured = (data.aiProviders as ParserProviderId[]) ?? [];
        if (configured.length > 0 && !configured.includes(aiProvider)) {
          setAiProvider(configured[0]);
        }
      })
      .catch(() => {});
  }, [aiProvider]);

  const proposalConfig = {
    vmdMarkupPercent,
    vmdPerTx,
    amexMarkupPercent,
    amexPerTx,
    surchargePercent,
    monthlyGatewayFee,
    zeroFeePerTx,
    estInterchangePercent,
  };

  const auditActive = hasActiveAudit(audit);
  const proposal = auditActive ? computeProposal(audit, proposalConfig) : null;
  const configuredAiProviders = availableProviders.filter((p) => p.mode === "ai" && p.configured);

  const applyAudit = useCallback((data: NormalizedAuditData, warnings: string[] = []) => {
    setAudit(data);
    setParseWarnings(warnings.length ? warnings : data.warnings);
    setUploadSuccess(true);
    setReviewConfirmed(false);
    setManualName(data.merchantName);
    setManualPeriod(data.statementPeriod);
    setManualVolume(data.grossVolume);
    setManualFees(data.totalFees);
    setManualTx(data.transactionCount);
    setManualVmdVol(data.visaMcDiscoverVolume);
    setManualVmdTx(data.visaMcDiscoverTx);
    setManualAmexVol(data.amexVolume);
    setManualAmexTx(data.amexTx);
    setManualIc(data.interchangeFees);
    setManualMarkup(data.processorMarkup);
    setManualSummary(data.analysisSummary);
  }, []);

  const processFile = async (file: File) => {
    if (file.type !== "application/pdf") {
      setParsingError("Please upload a valid PDF file.");
      return;
    }
    if (parserMode === "ai" && !aiConsent) {
      setParsingError("Confirm the privacy notice before sending a statement to an AI provider.");
      return;
    }

    setIsParsing(true);
    setParsingError(null);
    setUploadSuccess(false);

    try {
      const reader = new FileReader();
      const base64String = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(",")[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const provider: ParserProviderId = parserMode === "ai" ? aiProvider : "local";
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileBase64: base64String,
          fileName: file.name,
          mimeType: file.type,
          provider,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to parse PDF statement.");

      const { parseWarnings, confidence: _c, ...auditFields } = data;
      applyAudit(auditFields as NormalizedAuditData, parseWarnings ?? data.warnings ?? []);
    } catch (err: unknown) {
      setParsingError(err instanceof Error ? err.message : "An error occurred during file parsing.");
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === "dragenter" || e.type === "dragover");
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) await processFile(e.dataTransfer.files[0]);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeAuditData(
      {
        merchantName: manualName,
        statementPeriod: manualPeriod,
        grossVolume: manualVolume,
        totalFees: manualFees,
        transactionCount: manualTx,
        interchangeFees: manualIc > 0 ? manualIc : null,
        processorMarkup: manualMarkup > 0 ? manualMarkup : null,
        visaMcDiscoverVolume: manualVmdVol > 0 ? manualVmdVol : null,
        visaMcDiscoverTx: manualVmdTx > 0 ? manualVmdTx : null,
        amexVolume: manualAmexVol > 0 ? manualAmexVol : null,
        amexTx: manualAmexTx > 0 ? manualAmexTx : null,
        analysisSummary: manualSummary,
      },
      {
        source: "manual",
        estInterchangePercent,
        estVisaMcDiscSplit,
        fieldOverrides: {
          merchantName: "manual_override",
          statementPeriod: "manual_override",
          grossVolume: "manual_override",
          totalFees: "manual_override",
          transactionCount: "manual_override",
          interchangeFees: manualIc > 0 ? "manual_override" : undefined,
          processorMarkup: manualMarkup > 0 ? "manual_override" : undefined,
          visaMcDiscoverVolume: manualVmdVol > 0 ? "manual_override" : undefined,
          visaMcDiscoverTx: manualVmdTx > 0 ? "manual_override" : undefined,
          amexVolume: manualAmexVol > 0 ? "manual_override" : undefined,
          amexTx: manualAmexTx > 0 ? "manual_override" : undefined,
          analysisSummary: manualSummary ? "manual_override" : undefined,
        },
      }
    );
    applyAudit(normalized);
  };

  const loadDemoData = () => {
    applyAudit({ ...DEMO_AUDIT_DATA, extractedAt: new Date().toISOString() });
  };

  const handleDownloadStreamlit = () => {
    const element = document.createElement("a");
    const file = new Blob([STREAMLIT_SCRIPT_CONTENT], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = "kurv_statement_analyzer.py";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const handlePrintReport = () => {
    if (!reviewConfirmed || !auditActive || !proposal) return;
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) return;
    const html = buildProposalReportHtml(audit, proposalConfig, {
      preparedBy,
      includeAiSummary: audit.source !== "manual",
    });
    reportWindow.document.write(html);
    reportWindow.document.close();
    reportWindow.focus();
    setTimeout(() => reportWindow.print(), 500);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600 text-white p-2.5 rounded-xl shadow-md shadow-emerald-100">
              <TrendingDown className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Kurv Statement Analyzer
              </h1>
              <p className="text-xs text-slate-500">
                Merchant statement audit, processing cost analysis, and proposal generation
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={handleDownloadStreamlit}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-xl transition cursor-pointer"
            >
              <FileDown className="h-4 w-4" />
              <span>Download Local Streamlit Companion App</span>
            </button>
            <button
              onClick={handlePrintReport}
              disabled={!reviewConfirmed || !auditActive}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-xl border border-slate-200 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Export Proposal</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-6 self-start">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-100">
            <Sliders className="h-5 w-5 text-emerald-600" />
            <h2 className="text-md font-semibold text-slate-900">Kurv Schedule A Buy Rates</h2>
          </div>

          <div className="space-y-4">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Visa / MC / Discover</label>
            <div>
              <div className="flex justify-between text-xs text-slate-700 mb-1">
                <span>Basis Points Markup (%)</span>
                <span className="font-semibold text-emerald-600">{vmdMarkupPercent.toFixed(2)}%</span>
              </div>
              <input type="range" min="0" max="0.5" step="0.01" value={vmdMarkupPercent}
                onChange={(e) => setVmdMarkupPercent(parseFloat(e.target.value))}
                className="w-full accent-emerald-600 h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer" />
            </div>
            <div>
              <label className="block text-xs text-slate-700 mb-1">Per Transaction Markup ($)</label>
              <input type="number" step="0.01" value={vmdPerTx}
                onChange={(e) => setVmdPerTx(parseFloat(e.target.value) || 0)}
                className="block w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">American Express</label>
            <div>
              <div className="flex justify-between text-xs text-slate-700 mb-1">
                <span>Basis Points Markup (%)</span>
                <span className="font-semibold text-emerald-600">{amexMarkupPercent.toFixed(2)}%</span>
              </div>
              <input type="range" min="0" max="1" step="0.05" value={amexMarkupPercent}
                onChange={(e) => setAmexMarkupPercent(parseFloat(e.target.value))}
                className="w-full accent-emerald-600 h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer" />
            </div>
            <div>
              <label className="block text-xs text-slate-700 mb-1">Per Transaction Markup ($)</label>
              <input type="number" step="0.01" value={amexPerTx}
                onChange={(e) => setAmexPerTx(parseFloat(e.target.value) || 0)}
                className="block w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg" />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100">
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Zero-Fee / Surcharge Model</label>
            <div>
              <div className="flex justify-between text-xs text-slate-700 mb-1">
                <span>Surcharge Rate (%)</span>
                <span className="font-semibold text-emerald-600">{surchargePercent.toFixed(2)}%</span>
              </div>
              <input type="range" min="3" max="4" step="0.1" value={surchargePercent}
                onChange={(e) => setSurchargePercent(parseFloat(e.target.value))}
                className="w-full accent-emerald-600 h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Gateway SaaS ($)</label>
                <input type="number" value={monthlyGatewayFee}
                  onChange={(e) => setMonthlyGatewayFee(parseFloat(e.target.value) || 0)}
                  className="block w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">Network/Tx ($)</label>
                <input type="number" step="0.01" value={zeroFeePerTx}
                  onChange={(e) => setZeroFeePerTx(parseFloat(e.target.value) || 0)}
                  className="block w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg" />
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase">
              <Info className="h-3.5 w-3.5" />
              <span>Estimation Defaults</span>
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-700 mb-1">
                <span>Est. Interchange (%)</span>
                <span>{estInterchangePercent.toFixed(1)}%</span>
              </div>
              <input type="range" min="1" max="3" step="0.1" value={estInterchangePercent}
                onChange={(e) => setEstInterchangePercent(parseFloat(e.target.value))}
                className="w-full accent-slate-700 h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer" />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-700 mb-1">
                <span>Visa/MC Volume Split (%)</span>
                <span>{estVisaMcDiscSplit}%</span>
              </div>
              <input type="range" min="50" max="100" value={estVisaMcDiscSplit}
                onChange={(e) => setEstVisaMcDiscSplit(parseInt(e.target.value))}
                className="w-full accent-slate-700 h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer" />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <label className="block text-xs font-semibold text-slate-600">Prepared By</label>
            <input type="text" value={preparedBy} onChange={(e) => setPreparedBy(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg" />
          </div>
        </aside>

        <section className="lg:col-span-8 space-y-8">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <h2 className="text-md font-semibold text-slate-900">Statement Data Entry</h2>
              <button onClick={loadDemoData}
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 cursor-pointer">
                <Database className="h-3.5 w-3.5" />
                Load Demo Data
              </button>
            </div>

            <div className="mb-6">
              <label className="block text-xs font-semibold text-slate-600 mb-2">Parser Mode</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  { mode: "manual" as ParserMode, label: "Manual Entry", desc: "No API key required" },
                  { mode: "local" as ParserMode, label: "Local PDF Extraction", desc: "Server-side text parsing" },
                  { mode: "ai" as ParserMode, label: "AI Assist", desc: "Optional provider parsing" },
                ]).map(({ mode, label, desc }) => (
                  <button key={mode} type="button" onClick={() => { setParserMode(mode); setParsingError(null); }}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      parserMode === mode
                        ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}>
                    <div className="text-sm font-semibold text-slate-900">{label}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <AnimatePresence mode="wait">
              {parserMode === "manual" ? (
                <motion.form key="manual" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  onSubmit={handleManualSubmit} className="space-y-6">
                  <p className="text-sm text-slate-600">
                    Enter statement values directly. All calculations, comparisons, and exports work without AI or API keys.
                  </p>
                  <ManualFormFields
                    manualName={manualName} setManualName={setManualName}
                    manualPeriod={manualPeriod} setManualPeriod={setManualPeriod}
                    manualVolume={manualVolume} setManualVolume={setManualVolume}
                    manualFees={manualFees} setManualFees={setManualFees}
                    manualTx={manualTx} setManualTx={setManualTx}
                    manualIc={manualIc} setManualIc={setManualIc}
                    manualMarkup={manualMarkup} setManualMarkup={setManualMarkup}
                    manualVmdVol={manualVmdVol} setManualVmdVol={setManualVmdVol}
                    manualVmdTx={manualVmdTx} setManualVmdTx={setManualVmdTx}
                    manualAmexVol={manualAmexVol} setManualAmexVol={setManualAmexVol}
                    manualAmexTx={manualAmexTx} setManualAmexTx={setManualAmexTx}
                    manualSummary={manualSummary} setManualSummary={setManualSummary}
                  />
                  <button type="submit"
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition cursor-pointer">
                    Apply Values &amp; Build Proposal
                  </button>
                </motion.form>
              ) : (
                <motion.div key="upload" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
                  <p className="text-sm text-slate-600">
                    {parserMode === "local"
                      ? "Upload a PDF for local server-side text extraction. Fields with low confidence will be marked as estimated."
                      : "Upload a PDF for AI-assisted extraction. Review all values before exporting."}
                  </p>

                  {parserMode === "ai" && (
                    <div className="space-y-3">
                      {configuredAiProviders.length > 0 ? (
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">AI Provider</label>
                          <select value={aiProvider} onChange={(e) => setAiProvider(e.target.value as ParserProviderId)}
                            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg">
                            {configuredAiProviders.map((p) => (
                              <option key={p.id} value={p.id}>{p.label}</option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                          No AI providers configured. Add GEMINI_API_KEY (or other provider keys) to your server environment, or use Manual Entry / Local Extraction.
                        </div>
                      )}
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 flex gap-2">
                        <Shield className="h-4 w-4 shrink-0 text-slate-500" />
                        <div>
                          <p className="font-semibold text-slate-800 mb-1">Privacy Notice</p>
                          <p>{PRIVACY_NOTICE}</p>
                          <label className="flex items-center gap-2 mt-3 cursor-pointer">
                            <input type="checkbox" checked={aiConsent} onChange={(e) => setAiConsent(e.target.checked)}
                              className="rounded border-slate-300 text-emerald-600" />
                            <span className="font-medium text-slate-800">I understand and authorize AI parsing of this statement</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  <div onDragEnter={handleDrag} onDragOver={handleDrag} onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    className={`relative border-2 border-dashed rounded-xl p-8 text-center transition min-h-[160px] flex flex-col items-center justify-center ${
                      dragActive ? "border-emerald-500 bg-emerald-50/50" : "border-slate-200 bg-slate-50/50"
                    }`}>
                    <input type="file" accept=".pdf" onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      disabled={parserMode === "ai" && (configuredAiProviders.length === 0 || !aiConsent)} />
                    {isParsing ? (
                      <p className="text-sm font-semibold text-slate-900 animate-pulse">Parsing statement...</p>
                    ) : uploadSuccess ? (
                      <div className="space-y-1">
                        <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                        <p className="text-sm font-semibold">Statement parsed — review values below</p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Upload className="h-6 w-6 text-slate-500 mx-auto" />
                        <p className="text-sm font-semibold">Drag and drop statement PDF or browse</p>
                      </div>
                    )}
                  </div>

                  {parsingError && (
                    <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 flex gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{parsingError}</span>
                    </div>
                  )}

                  {parseWarnings.length > 0 && (
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                      <p className="font-semibold mb-1">Parsing warnings</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {parseWarnings.map((w, i) => <li key={i}>{w}</li>)}
                      </ul>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {!auditActive ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
              <FileText className="h-10 w-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-lg font-semibold text-slate-700">No Active Audit</h3>
              <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
                Enter statement values manually, upload a PDF for local extraction, or use AI Assist. You can also load demo data to explore the proposal engine.
              </p>
            </div>
          ) : proposal && (
            <>
              <AuditDashboard audit={audit} proposal={proposal} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <ProposalTrackCard title="Track A: Interchange-Plus Optimization" color="blue"
                  monthlyFees={proposal.trackA.proposedTotalFees}
                  monthlySavings={proposal.trackA.monthlySavings}
                  annualSavings={proposal.trackA.annualizedSavings}
                  effectiveRate={proposal.trackA.proposedEffectiveRate}
                  savingsLabel={proposal.savingsLabel}
                  details={[
                    { label: "Current total fees", value: `$${formatCurrency(proposal.trackA.currentTotalFees)}` },
                    { label: "Interchange (actual/est.)", value: `$${formatCurrency(proposal.trackA.interchange)}` },
                    { label: "Current processor markup", value: `$${formatCurrency(proposal.trackA.currentProcessorMarkup)}` },
                    { label: "Proposed Kurv markup", value: `$${formatCurrency(proposal.trackA.proposedKurvMarkup)}` },
                  ]} />
                <ProposalTrackCard title="Track B: Zero-Fee / Surcharge Model" color="emerald"
                  monthlyFees={proposal.trackB.totalMerchantCost}
                  monthlySavings={proposal.trackB.monthlySavings}
                  annualSavings={proposal.trackB.annualizedSavings}
                  effectiveRate={proposal.trackB.proposedEffectiveRate}
                  savingsLabel={proposal.savingsLabel}
                  details={[
                    { label: "Gateway SaaS fee", value: `$${formatCurrency(proposal.trackB.merchantGatewayFee)}` },
                    { label: "Network/tx fees", value: `$${formatCurrency(proposal.trackB.merchantPerTxNetworkFee)}` },
                    { label: "Total merchant cost", value: `$${formatCurrency(proposal.trackB.totalMerchantCost)}` },
                  ]} />
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4">
                  Surcharge Feasibility Estimate
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                  <MetricBox label="Configured surcharge" value={formatPercent(proposal.surcharge.configuredSurchargePercent)} />
                  <MetricBox label="Est. eligible credit volume" value={`$${formatCurrency(proposal.surcharge.estimatedEligibleCreditVolume)}`} />
                  <MetricBox label="Est. surcharge collected" value={`$${formatCurrency(proposal.surcharge.estimatedSurchargeCollected)}`} />
                </div>
                <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                  {proposal.surcharge.notes.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </div>

              {audit.analysisSummary && (
                <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-6">
                  <h4 className="text-sm font-bold text-slate-800 mb-2">Audit Observations</h4>
                  <p className="text-xs text-amber-950 whitespace-pre-line font-mono">{audit.analysisSummary}</p>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-emerald-600" />
                  <h4 className="text-sm font-bold text-slate-800">Review &amp; Lock Values</h4>
                </div>
                {hasEstimatedFields(audit) && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                    Some fields are estimated or missing. Verify all values before exporting to a client.
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {Object.entries(audit.fieldStatus).map(([key, status]) => (
                    <span key={key} className={`text-[10px] px-2 py-0.5 rounded-full border ${STATUS_BADGE[status] ?? ""}`}>
                      {key}: {status}
                    </span>
                  ))}
                </div>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" checked={reviewConfirmed} onChange={(e) => setReviewConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600" />
                  <span className="text-sm text-slate-700">
                    I have reviewed the audit numbers and confirm they are ready for export.
                  </span>
                </label>
              </div>

              <div className="p-4 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-600">
                <b>Compliance disclaimer:</b> {COMPLIANCE_DISCLAIMER}
              </div>
            </>
          )}
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 mt-auto py-6">
        <div className="max-w-7xl mx-auto px-4 text-center text-xs text-slate-500">
          Kurv Statement Analyzer &amp; Optimization Engine &copy; {new Date().getFullYear()} — Internal sales &amp; audit tool
        </div>
      </footer>
    </div>
  );
}

function ManualFormFields(props: {
  manualName: string; setManualName: (v: string) => void;
  manualPeriod: string; setManualPeriod: (v: string) => void;
  manualVolume: number; setManualVolume: (v: number) => void;
  manualFees: number; setManualFees: (v: number) => void;
  manualTx: number; setManualTx: (v: number) => void;
  manualIc: number; setManualIc: (v: number) => void;
  manualMarkup: number; setManualMarkup: (v: number) => void;
  manualVmdVol: number; setManualVmdVol: (v: number) => void;
  manualVmdTx: number; setManualVmdTx: (v: number) => void;
  manualAmexVol: number; setManualAmexVol: (v: number) => void;
  manualAmexTx: number; setManualAmexTx: (v: number) => void;
  manualSummary: string; setManualSummary: (v: string) => void;
}) {
  const p = props;
  const inputCls = "w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500";
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Merchant Name</label>
          <input type="text" value={p.manualName} onChange={(e) => p.setManualName(e.target.value)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Statement Period</label>
          <input type="text" value={p.manualPeriod} onChange={(e) => p.setManualPeriod(e.target.value)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Gross Processing Volume ($)</label>
          <input type="number" value={p.manualVolume} onChange={(e) => p.setManualVolume(parseFloat(e.target.value) || 0)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Total Processor Fees ($)</label>
          <input type="number" value={p.manualFees} onChange={(e) => p.setManualFees(parseFloat(e.target.value) || 0)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Transaction Count</label>
          <input type="number" value={p.manualTx} onChange={(e) => p.setManualTx(parseInt(e.target.value) || 0)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Interchange ($, 0 = estimate)</label>
          <input type="number" value={p.manualIc} onChange={(e) => p.setManualIc(parseFloat(e.target.value) || 0)} className={inputCls} /></div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4">
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Visa/MC/Disc Volume ($)</label>
          <input type="number" value={p.manualVmdVol} onChange={(e) => p.setManualVmdVol(parseFloat(e.target.value) || 0)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Visa/MC/Disc Transactions</label>
          <input type="number" value={p.manualVmdTx} onChange={(e) => p.setManualVmdTx(parseInt(e.target.value) || 0)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Amex Volume ($)</label>
          <input type="number" value={p.manualAmexVol} onChange={(e) => p.setManualAmexVol(parseFloat(e.target.value) || 0)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Amex Transactions</label>
          <input type="number" value={p.manualAmexTx} onChange={(e) => p.setManualAmexTx(parseInt(e.target.value) || 0)} className={inputCls} /></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Processor Markup ($, 0 = derive)</label>
          <input type="number" value={p.manualMarkup} onChange={(e) => p.setManualMarkup(parseFloat(e.target.value) || 0)} className={inputCls} /></div>
      </div>
      <div><label className="block text-xs font-semibold text-slate-600 mb-1">Audit Observations</label>
        <textarea value={p.manualSummary} onChange={(e) => p.setManualSummary(e.target.value)} rows={3} className={inputCls} /></div>
    </>
  );
}

function AuditDashboard({ audit, proposal }: { audit: NormalizedAuditData; proposal: ReturnType<typeof computeProposal> }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileText className="h-5 w-5 text-emerald-600" />
            Active Audit: <span className="text-emerald-700">{audit.merchantName}</span>
          </h3>
          <p className="text-xs text-slate-500">Period: {audit.statementPeriod} · Source: {audit.source}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MetricBox label="Gross Volume" value={`$${formatCurrency(audit.grossVolume)}`} />
        <MetricBox label="Total Fees" value={`$${formatCurrency(audit.totalFees)}`} accent="red" />
        <MetricBox label="Effective Rate" value={formatPercent(proposal.currentEffectiveRate)} />
        <MetricBox label="Transactions" value={audit.transactionCount.toLocaleString()} />
      </div>
    </div>
  );
}

function MetricBox({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="text-[10px] uppercase font-semibold text-slate-400 mb-1">{label}</div>
      <div className={`text-lg font-bold font-mono ${accent === "red" ? "text-red-600" : "text-slate-800"}`}>{value}</div>
    </div>
  );
}

function ProposalTrackCard({ title, color, monthlyFees, monthlySavings, annualSavings, effectiveRate, savingsLabel, details }: {
  title: string; color: "blue" | "emerald"; monthlyFees: number; monthlySavings: number;
  annualSavings: number; effectiveRate: number; savingsLabel: string;
  details: { label: string; value: string }[];
}) {
  const border = color === "blue" ? "border-blue-500" : "border-emerald-500";
  const Icon = color === "blue" ? TrendingDown : TrendingUp;
  return (
    <div className={`bg-white border border-slate-200 rounded-2xl p-6 shadow-sm relative overflow-hidden border-l-4 ${border}`}>
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-md font-bold text-slate-900">{title}</h4>
        <Icon className={`h-5 w-5 ${color === "blue" ? "text-blue-500" : "text-emerald-500"}`} />
      </div>
      <div className="space-y-1.5 text-xs text-slate-500 mb-4">
        {details.map((d) => (
          <div key={d.label} className="flex justify-between"><span>{d.label}</span><span className="font-mono text-slate-700">{d.value}</span></div>
        ))}
      </div>
      <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
        <div className="text-sm font-semibold">Proposed monthly: ${formatCurrency(monthlyFees)}</div>
        <div className="text-xs text-emerald-700 font-semibold mt-1">
          {savingsLabel}: ${formatCurrency(monthlySavings)}/mo · ${formatCurrency(annualSavings)}/yr
        </div>
        <div className="text-xs text-slate-500 mt-1">Effective rate: {formatPercent(effectiveRate)}</div>
      </div>
    </div>
  );
}
