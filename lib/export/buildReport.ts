import { COMPLIANCE_DISCLAIMER } from "@/lib/parsing/config";
import type { NormalizedAuditData } from "@/lib/parsing/types";
import { computeProposal, formatCurrency, formatPercent, type ProposalConfig } from "@/lib/proposal/engine";
import { escapeHtml, escapeHtmlMultiline } from "./escapeHtml";

export interface ReportOptions {
  preparedBy?: string;
  includeAiSummary?: boolean;
}

const FIELD_LABELS: Record<string, string> = {
  merchantName: "Merchant Name",
  statementPeriod: "Statement Period",
  grossVolume: "Gross Volume",
  totalFees: "Total Fees",
  transactionCount: "Transaction Count",
  interchangeFees: "Interchange Fees",
  processorMarkup: "Processor Markup",
  visaMcDiscoverVolume: "Visa/MC/Discover Volume",
  visaMcDiscoverTx: "Visa/MC/Discover Transactions",
  amexVolume: "Amex Volume",
  amexTx: "Amex Transactions",
  analysisSummary: "Audit Observations",
};

function statusLabel(status: string): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "estimated":
      return "Estimated";
    case "missing":
      return "Missing";
    case "manual_override":
      return "Manual Override";
    default:
      return status;
  }
}

export function buildProposalReportHtml(
  audit: NormalizedAuditData,
  config: ProposalConfig,
  options: ReportOptions = {}
): string {
  const proposal = computeProposal(audit, config);
  const preparedBy = options.preparedBy ?? "Kurv";
  const includeAiSummary = options.includeAiSummary ?? false;
  const savingsWord = proposal.savingsLabel;

  const assumptionsHtml = audit.warnings
    .map((w) => `<li>${escapeHtml(w)}</li>`)
    .join("");

  const fieldStatusRows = Object.entries(audit.fieldStatus)
    .map(([key, status]) => {
      const label = FIELD_LABELS[key] ?? key;
      const value = (audit as unknown as Record<string, unknown>)[key];
      const display =
        typeof value === "number"
          ? key === "transactionCount"
            ? Math.round(value).toLocaleString()
            : `$${formatCurrency(value)}`
          : escapeHtml(value);
      return `<tr><td>${escapeHtml(label)}</td><td>${display}</td><td>${escapeHtml(statusLabel(status))}</td></tr>`;
    })
    .join("");

  const summarySection =
    includeAiSummary && audit.source !== "manual"
      ? `
        <div class="section">
          <div class="section-title">Audit Observations</div>
          <div class="notice">${escapeHtmlMultiline(audit.analysisSummary)}</div>
        </div>`
      : audit.analysisSummary
        ? `
        <div class="section">
          <div class="section-title">Audit Observations (Reviewed)</div>
          <div class="notice">${escapeHtmlMultiline(audit.analysisSummary)}</div>
        </div>`
        : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Kurv Statement Analyzer — Proposal</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; line-height: 1.5; margin: 40px; }
    .header { border-bottom: 3px solid #111827; padding-bottom: 20px; margin-bottom: 30px; }
    .title { font-size: 26px; font-weight: bold; }
    .subtitle { font-size: 13px; color: #4B5563; margin-top: 5px; text-transform: uppercase; letter-spacing: 0.05em; }
    .merchant-info { margin-top: 20px; font-size: 15px; background: #F9FAFB; padding: 15px; border-radius: 8px; border: 1px solid #E5E7EB; }
    .section { margin-top: 36px; }
    .section-title { font-size: 18px; font-weight: bold; margin-bottom: 12px; border-bottom: 1px solid #E5E7EB; padding-bottom: 8px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .card { border: 1px solid #E5E7EB; border-radius: 8px; padding: 20px; }
    .table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 14px; }
    .table th, .table td { border: 1px solid #E5E7EB; padding: 10px; text-align: left; }
    .table th { background: #F9FAFB; }
    .savings { color: #059669; font-weight: 600; }
    .notice { background: #FFFBEB; border: 1px solid #F59E0B; padding: 16px; border-radius: 8px; font-size: 13px; }
    .disclaimer { background: #F3F4F6; border: 1px solid #D1D5DB; padding: 16px; border-radius: 8px; font-size: 12px; color: #374151; margin-top: 24px; }
    .footer { margin-top: 48px; font-size: 12px; color: #6B7280; text-align: center; border-top: 1px solid #E5E7EB; padding-top: 20px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="title">Kurv Statement Analyzer &amp; Optimization Engine</div>
    <div class="subtitle">Merchant Statement Audit &amp; Proposal</div>
  </div>

  <div class="merchant-info">
    <div><b>Prepared for:</b> ${escapeHtml(audit.merchantName)}</div>
    <div><b>Audit period:</b> ${escapeHtml(audit.statementPeriod)}</div>
    <div><b>Prepared by:</b> ${escapeHtml(preparedBy)}</div>
    <div><b>Data source:</b> ${escapeHtml(audit.source)}</div>
    <div><b>Savings basis:</b> ${escapeHtml(savingsWord)} — not guaranteed</div>
  </div>

  <div class="section">
    <div class="section-title">1. Current Statement Footprint</div>
    <table class="table">
      <tr><td>Gross Processing Volume</td><td>$${formatCurrency(audit.grossVolume)}</td></tr>
      <tr><td>Total Card Fees</td><td style="color:#DC2626;font-weight:600;">$${formatCurrency(audit.totalFees)}</td></tr>
      <tr><td>Transaction Count</td><td>${audit.transactionCount.toLocaleString()}</td></tr>
      <tr><td>Effective Rate</td><td><b>${formatPercent(proposal.currentEffectiveRate)}</b></td></tr>
      <tr><td>Interchange (actual/estimated)</td><td>$${formatCurrency(proposal.calculatedInterchange)}</td></tr>
      <tr><td>Current Processor Markup</td><td>$${formatCurrency(proposal.currentMarkup)}</td></tr>
    </table>
  </div>

  <div class="section">
    <div class="section-title">2. Field Status &amp; Assumptions</div>
    <table class="table">
      <thead><tr><th>Field</th><th>Value</th><th>Status</th></tr></thead>
      <tbody>${fieldStatusRows}</tbody>
    </table>
    ${assumptionsHtml ? `<ul style="font-size:13px;margin-top:12px;">${assumptionsHtml}</ul>` : ""}
  </div>

  <div class="section">
    <div class="section-title">3. Optimization Tracks</div>
    <div class="grid-2">
      <div class="card" style="border-left:4px solid #3B82F6;">
        <b>Track A: Interchange-Plus Optimization</b>
        <p style="font-size:13px;color:#4B5563;">Maps wholesale interchange + Kurv Schedule A buy rates.</p>
        <p><b>Proposed monthly fees:</b> $${formatCurrency(proposal.trackA.proposedTotalFees)}</p>
        <p>Interchange: $${formatCurrency(proposal.trackA.interchange)}</p>
        <p>Kurv markup: $${formatCurrency(proposal.trackA.proposedKurvMarkup)}</p>
        <p class="savings">Monthly ${savingsWord}: $${formatCurrency(proposal.trackA.monthlySavings)}</p>
        <p class="savings">Annualized ${savingsWord}: $${formatCurrency(proposal.trackA.annualizedSavings)}</p>
        <p>Proposed effective rate: ${formatPercent(proposal.trackA.proposedEffectiveRate)}</p>
      </div>
      <div class="card" style="border-left:4px solid #10B981;">
        <b>Track B: Zero-Fee / Surcharge Model Estimate</b>
        <p style="font-size:13px;color:#4B5563;">Merchant-side cost reduction via gateway SaaS + per-tx network fees.</p>
        <p>Gateway SaaS fee: $${formatCurrency(proposal.trackB.merchantGatewayFee)}</p>
        <p>Network/tx fees: $${formatCurrency(proposal.trackB.merchantPerTxNetworkFee)}</p>
        <p><b>Total merchant cost:</b> $${formatCurrency(proposal.trackB.totalMerchantCost)}</p>
        <p class="savings">Monthly ${savingsWord}: $${formatCurrency(proposal.trackB.monthlySavings)}</p>
        <p class="savings">Annualized ${savingsWord}: $${formatCurrency(proposal.trackB.annualizedSavings)}</p>
        <p>Proposed effective rate: ${formatPercent(proposal.trackB.proposedEffectiveRate)}</p>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">4. Surcharge Feasibility Estimate</div>
    <div class="notice">
      <p><b>Configured surcharge rate:</b> ${formatPercent(proposal.surcharge.configuredSurchargePercent)}</p>
      <p><b>Estimated eligible credit volume:</b> $${formatCurrency(proposal.surcharge.estimatedEligibleCreditVolume)}</p>
      <p><b>Estimated surcharge collected:</b> $${formatCurrency(proposal.surcharge.estimatedSurchargeCollected)}</p>
      <ul>
        ${proposal.surcharge.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}
      </ul>
    </div>
  </div>

  ${summarySection}

  <div class="disclaimer">
    <b>Compliance disclaimer:</b> ${escapeHtml(COMPLIANCE_DISCLAIMER)}
  </div>

  <div class="footer">
    Kurv Statement Analyzer &amp; Optimization Engine — Confidential merchant audit document.<br>
    This report provides estimates for internal sales and audit conversations. It is not legal, tax, or compliance advice.
  </div>
</body>
</html>`;
}
