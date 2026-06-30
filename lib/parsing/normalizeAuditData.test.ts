import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, escapeHtmlMultiline } from "../export/escapeHtml";
import { normalizeAuditData, parseCurrencyValue, safeNumber } from "../parsing/normalizeAuditData";
import { computeProposal } from "../proposal/engine";
import { createEmptyAudit } from "../demoData";
import type { NormalizedAuditData } from "../parsing/types";

describe("parseCurrencyValue", () => {
  it("parses currency strings", () => {
    assert.equal(parseCurrencyValue("$1,234.56"), 1234.56);
    assert.equal(parseCurrencyValue("2.5%"), 2.5);
  });

  it("returns null for invalid input", () => {
    assert.equal(parseCurrencyValue(""), null);
    assert.equal(parseCurrencyValue("abc"), null);
    assert.equal(parseCurrencyValue(NaN), null);
  });
});

describe("normalizeAuditData", () => {
  it("defaults missing numeric fields safely", () => {
    const result = normalizeAuditData({});
    assert.equal(result.grossVolume, 0);
    assert.equal(result.totalFees, 0);
    assert.equal(result.transactionCount, 1);
    assert.ok(!Number.isNaN(result.interchangeFees));
    assert.ok(!Number.isNaN(result.processorMarkup));
  });

  it("estimates brand split when missing", () => {
    const result = normalizeAuditData(
      { grossVolume: 100000, totalFees: 3000, transactionCount: 1000 },
      { estVisaMcDiscSplit: 80 }
    );
    assert.equal(result.visaMcDiscoverVolume, 80000);
    assert.ok(Math.abs(result.amexVolume - 20000) < 0.01);
    assert.ok(result.warnings.some((w) => w.includes("brand")));
  });

  it("estimates interchange when missing", () => {
    const result = normalizeAuditData(
      { grossVolume: 100000, totalFees: 3000, transactionCount: 500 },
      { estInterchangePercent: 2.0 }
    );
    assert.equal(result.interchangeFees, 2000);
    assert.equal(result.fieldStatus.interchangeFees, "estimated");
  });

  it("prevents negative gross volume and fees", () => {
    const result = normalizeAuditData({ grossVolume: -100, totalFees: -50, transactionCount: 10 });
    assert.equal(result.grossVolume, 0);
    assert.equal(result.totalFees, 0);
  });
});

describe("computeProposal", () => {
  const baseAudit: NormalizedAuditData = {
    ...createEmptyAudit(),
    merchantName: "Test Merchant",
    statementPeriod: "Jan 2026",
    grossVolume: 100000,
    totalFees: 3200,
    transactionCount: 800,
    interchangeFees: 1900,
    processorMarkup: 1300,
    visaMcDiscoverVolume: 85000,
    visaMcDiscoverTx: 680,
    amexVolume: 15000,
    amexTx: 120,
    fieldStatus: {
      merchantName: "verified",
      statementPeriod: "verified",
      grossVolume: "verified",
      totalFees: "verified",
      transactionCount: "verified",
      interchangeFees: "verified",
      processorMarkup: "verified",
      visaMcDiscoverVolume: "verified",
      visaMcDiscoverTx: "verified",
      amexVolume: "verified",
      amexTx: "verified",
      analysisSummary: "verified",
    },
  };

  const config = {
    vmdMarkupPercent: 0.05,
    vmdPerTx: 0.05,
    amexMarkupPercent: 0.15,
    amexPerTx: 0.10,
    surchargePercent: 3.5,
    monthlyGatewayFee: 49,
    zeroFeePerTx: 0.10,
    estInterchangePercent: 1.9,
  };

  it("computes Track A without NaN", () => {
    const result = computeProposal(baseAudit, config);
    assert.ok(Number.isFinite(result.trackA.proposedTotalFees));
    assert.ok(Number.isFinite(result.trackA.monthlySavings));
    assert.ok(Number.isFinite(result.trackA.proposedEffectiveRate));
    assert.ok(result.trackA.proposedKurvMarkup > 0);
  });

  it("computes Track B without NaN", () => {
    const result = computeProposal(baseAudit, config);
    assert.equal(result.trackB.merchantGatewayFee, 49);
    assert.equal(result.trackB.merchantPerTxNetworkFee, 80);
    assert.ok(Number.isFinite(result.trackB.totalMerchantCost));
    assert.ok(Number.isFinite(result.trackB.proposedEffectiveRate));
  });

  it("handles zero volume without NaN", () => {
    const empty = { ...baseAudit, grossVolume: 0, totalFees: 0, transactionCount: 1 };
    const result = computeProposal(empty, config);
    assert.equal(result.currentEffectiveRate, 0);
    assert.equal(result.trackA.proposedEffectiveRate, 0);
    assert.equal(result.trackB.proposedEffectiveRate, 0);
  });

  it("uses estimated savings label when fields are estimated", () => {
    const estimated = {
      ...baseAudit,
      fieldStatus: { ...baseAudit.fieldStatus, interchangeFees: "estimated" as const },
    };
    const result = computeProposal(estimated, config);
    assert.equal(result.savingsLabel, "estimated savings");
  });
});

describe("escapeHtml", () => {
  it("escapes HTML entities", () => {
    assert.equal(escapeHtml('<script>alert("xss")</script>'), "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    assert.equal(escapeHtml("Tom & Jerry"), "Tom &amp; Jerry");
  });

  it("escapes multiline content", () => {
    assert.equal(escapeHtmlMultiline("line1\nline2"), "line1<br>line2");
  });
});

describe("safeNumber", () => {
  it("never returns NaN", () => {
    assert.equal(safeNumber(undefined), 0);
    assert.equal(safeNumber("not a number"), 0);
    assert.equal(safeNumber(Infinity), 0);
  });
});
