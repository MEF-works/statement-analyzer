import type { NormalizedAuditData } from "@/lib/parsing/types";

export interface ProposalConfig {
  vmdMarkupPercent: number;
  vmdPerTx: number;
  amexMarkupPercent: number;
  amexPerTx: number;
  surchargePercent: number;
  monthlyGatewayFee: number;
  zeroFeePerTx: number;
  estInterchangePercent: number;
}

export interface TrackAProposal {
  currentTotalFees: number;
  interchange: number;
  currentProcessorMarkup: number;
  proposedKurvMarkup: number;
  proposedTotalFees: number;
  monthlySavings: number;
  annualizedSavings: number;
  proposedEffectiveRate: number;
}

export interface TrackBProposal {
  merchantGatewayFee: number;
  merchantPerTxNetworkFee: number;
  totalMerchantCost: number;
  monthlySavings: number;
  annualizedSavings: number;
  proposedEffectiveRate: number;
}

export interface SurchargeFeasibility {
  configuredSurchargePercent: number;
  estimatedEligibleCreditVolume: number;
  estimatedSurchargeCollected: number;
  notes: string[];
}

export interface ProposalResult {
  currentEffectiveRate: number;
  averageTicket: number;
  calculatedInterchange: number;
  currentMarkup: number;
  trackA: TrackAProposal;
  trackB: TrackBProposal;
  surcharge: SurchargeFeasibility;
  savingsLabel: "estimated savings" | "projected savings";
}

function safeRate(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  const rate = (numerator / denominator) * 100;
  return Number.isFinite(rate) ? rate : 0;
}

export function computeProposal(
  audit: NormalizedAuditData,
  config: ProposalConfig
): ProposalResult {
  const grossVolume = Math.max(0, audit.grossVolume);
  const totalFees = Math.max(0, audit.totalFees);
  const txCount = Math.max(1, audit.transactionCount);

  const calculatedInterchange =
    audit.interchangeFees > 0
      ? audit.interchangeFees
      : grossVolume * (config.estInterchangePercent / 100);

  const currentMarkup = Math.max(0, totalFees - calculatedInterchange);
  const currentEffectiveRate = safeRate(totalFees, grossVolume);
  const averageTicket = grossVolume / txCount;

  const proposedVmdMarkup =
    audit.visaMcDiscoverVolume * (config.vmdMarkupPercent / 100) +
    audit.visaMcDiscoverTx * config.vmdPerTx;
  const proposedAmexMarkup =
    audit.amexVolume * (config.amexMarkupPercent / 100) +
    audit.amexTx * config.amexPerTx;
  const kurvStandardMarkup = proposedVmdMarkup + proposedAmexMarkup;
  const kurvStandardTotalFees = calculatedInterchange + kurvStandardMarkup;
  const standardMonthlySavings = totalFees - kurvStandardTotalFees;
  const standardAnnualizedSavings = standardMonthlySavings * 12;
  const proposedStandardEffectiveRate = safeRate(kurvStandardTotalFees, grossVolume);

  const merchantPerTxNetworkFee = txCount * config.zeroFeePerTx;
  const proposedZeroFeeMerchantCost = merchantPerTxNetworkFee + config.monthlyGatewayFee;
  const zeroFeeMonthlySavings = totalFees - proposedZeroFeeMerchantCost;
  const zeroFeeAnnualizedSavings = zeroFeeMonthlySavings * 12;
  const proposedZeroFeeEffectiveRate = safeRate(proposedZeroFeeMerchantCost, grossVolume);

  // Estimate eligible credit volume (~70% of VMD volume as credit; debit/prepaid excluded from surcharge)
  const estimatedEligibleCreditVolume = audit.visaMcDiscoverVolume * 0.7 + audit.amexVolume * 0.85;
  const estimatedSurchargeCollected =
    estimatedEligibleCreditVolume * (config.surchargePercent / 100);

  const allVerified = Object.values(audit.fieldStatus).every(
    (s) => s === "verified" || s === "manual_override"
  );

  return {
    currentEffectiveRate,
    averageTicket,
    calculatedInterchange,
    currentMarkup,
    trackA: {
      currentTotalFees: totalFees,
      interchange: calculatedInterchange,
      currentProcessorMarkup: currentMarkup,
      proposedKurvMarkup: kurvStandardMarkup,
      proposedTotalFees: kurvStandardTotalFees,
      monthlySavings: standardMonthlySavings,
      annualizedSavings: standardAnnualizedSavings,
      proposedEffectiveRate: proposedStandardEffectiveRate,
    },
    trackB: {
      merchantGatewayFee: config.monthlyGatewayFee,
      merchantPerTxNetworkFee,
      totalMerchantCost: proposedZeroFeeMerchantCost,
      monthlySavings: zeroFeeMonthlySavings,
      annualizedSavings: zeroFeeAnnualizedSavings,
      proposedEffectiveRate: proposedZeroFeeEffectiveRate,
    },
    surcharge: {
      configuredSurchargePercent: config.surchargePercent,
      estimatedEligibleCreditVolume,
      estimatedSurchargeCollected,
      notes: [
        "Debit and prepaid cards cannot be surcharged.",
        "Eligibility depends on card brand rules, processor setup, merchant location, and proper disclosures.",
        "This is a surcharge model estimate subject to compliance review — not automatic compliance.",
      ],
    },
    savingsLabel: allVerified ? "projected savings" : "estimated savings",
  };
}

export function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPercent(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "0.00%";
  return `${value.toFixed(digits)}%`;
}
