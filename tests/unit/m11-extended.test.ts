import { describe, test, expect } from "bun:test";
import { complianceService, ComplianceDecision, VerificationLevel } from "../../src/lib/core/compliance/compliance-service";

describe("Compliance — Extended Identity", () => {
  for (const type of ["USER", "MERCHANT", "LIQUIDITY_PROVIDER", "COMMUNITY_PROVIDER", "DEVELOPER", "INSTITUTION"]) {
    test(`create identity for ${type}`, async () => {
      const id = await complianceService.createIdentity({ entityType: type, entityId: `ext_${type}_${Date.now()}`, country: "GH" });
      expect(id).toBeTruthy();
    });
  }

  test("update to STANDARD level", async () => {
    const entityId = `std_${Date.now()}`;
    const id = await complianceService.createIdentity({ entityType: "USER", entityId, country: "GH" });
    await complianceService.updateVerificationLevel(id, VerificationLevel.STANDARD);
    const profile = await complianceService.getIdentity("USER", entityId);
    expect(profile!.verificationLevel).toBe("STANDARD");
  });

  test("update to ENHANCED level", async () => {
    const entityId = `enh_${Date.now()}`;
    const id = await complianceService.createIdentity({ entityType: "USER", entityId, country: "GH" });
    await complianceService.updateVerificationLevel(id, VerificationLevel.ENHANCED);
    const profile = await complianceService.getIdentity("USER", entityId);
    expect(profile!.verificationLevel).toBe("ENHANCED");
  });

  test("revert to UNVERIFIED", async () => {
    const entityId = `rev_${Date.now()}`;
    const id = await complianceService.createIdentity({ entityType: "USER", entityId, country: "GH" });
    await complianceService.updateVerificationLevel(id, VerificationLevel.BASIC);
    await complianceService.updateVerificationLevel(id, VerificationLevel.UNVERIFIED);
    const profile = await complianceService.getIdentity("USER", entityId);
    expect(profile!.verificationLevel).toBe("UNVERIFIED");
    expect(profile!.complianceStatus).toBe("PENDING");
  });

  test("filter by complianceStatus COMPLIANT", async () => {
    const id = await complianceService.createIdentity({ entityType: "USER", entityId: `comp_${Date.now()}`, country: "GH" });
    await complianceService.updateVerificationLevel(id, VerificationLevel.BASIC);
    const compliant = await complianceService.listIdentities({ complianceStatus: "COMPLIANT" });
    expect(compliant.every((i) => i.complianceStatus === "COMPLIANT")).toBe(true);
  });
});

describe("Compliance — Extended KYC", () => {
  test("KYC with persona provider", async () => {
    const id = await complianceService.createIdentity({ entityType: "USER", entityId: `persona_${Date.now()}`, country: "GH" });
    const result = await complianceService.runKYC({ identityProfileId: id, provider: "persona", checkType: "IDENTITY", screenedName: "Persona Test" });
    expect(result.status).toBe("CLEAR");
  });

  test("KYC with sumsub provider", async () => {
    const id = await complianceService.createIdentity({ entityType: "USER", entityId: `sumsub_${Date.now()}`, country: "NG" });
    const result = await complianceService.runKYC({ identityProfileId: id, provider: "sumsub", checkType: "IDENTITY", screenedName: "Sumsub Test" });
    expect(result.status).toBe("CLEAR");
  });

  test("KYC with onfido provider", async () => {
    const id = await complianceService.createIdentity({ entityType: "USER", entityId: `onfido_${Date.now()}`, country: "KE" });
    const result = await complianceService.runKYC({ identityProfileId: id, provider: "onfido", checkType: "IDENTITY", screenedName: "Onfido Test" });
    expect(result.status).toBe("CLEAR");
  });

  test("KYC with manual provider", async () => {
    const id = await complianceService.createIdentity({ entityType: "USER", entityId: `manual_${Date.now()}`, country: "GH" });
    const result = await complianceService.runKYC({ identityProfileId: id, provider: "manual", checkType: "IDENTITY", screenedName: "Manual Test" });
    expect(result.status).toBe("CLEAR");
  });
});

describe("Compliance — Extended KYB", () => {
  test("KYB for merchant", async () => {
    const id = await complianceService.createIdentity({ entityType: "MERCHANT", entityId: `kyb_merchant_${Date.now()}`, country: "GH" });
    const result = await complianceService.runKYB({ identityProfileId: id, provider: "persona", businessName: "Merchant Ltd" });
    expect(result.status).toBe("CLEAR");
  });

  test("KYB for liquidity provider", async () => {
    const id = await complianceService.createIdentity({ entityType: "LIQUIDITY_PROVIDER", entityId: `kyb_lp_${Date.now()}`, country: "NG" });
    const result = await complianceService.runKYB({ identityProfileId: id, provider: "sumsub", businessName: "LP Inc", registrationNumber: "RC999888", jurisdiction: "NG" });
    expect(result.status).toBe("CLEAR");
  });

  test("KYB for institution", async () => {
    const id = await complianceService.createIdentity({ entityType: "INSTITUTION", entityId: `kyb_inst_${Date.now()}`, country: "US" });
    const result = await complianceService.runKYB({ identityProfileId: id, provider: "persona", businessName: "Global Bank Corp" });
    expect(result.status).toBe("CLEAR");
  });
});

describe("Compliance — Extended Sanctions", () => {
  test("screen user with OFAC", async () => {
    const result = await complianceService.screenSanctions({ entityType: "USER", entityId: `ofac_${Date.now()}`, screenedName: "Test User", listSource: "OFAC" });
    expect(result.matchStatus).toBe("NO_MATCH");
  });

  test("screen merchant with UN", async () => {
    const result = await complianceService.screenSanctions({ entityType: "MERCHANT", entityId: `un_${Date.now()}`, screenedName: "Test Corp", listSource: "UN" });
    expect(result.matchStatus).toBe("NO_MATCH");
  });

  test("screen with country", async () => {
    const result = await complianceService.screenSanctions({ entityType: "USER", entityId: `country_${Date.now()}`, screenedName: "Country Test", screenedCountry: "GH", listSource: "OFAC" });
    expect(result.matchStatus).toBe("NO_MATCH");
  });
});

describe("Compliance — Extended AML", () => {
  test("assess medium amount", async () => {
    const result = await complianceService.assessTransactionRisk({ amount: "150000", currency: "GHS", country: "GH", entityType: "USER", entityId: `med_aml_${Date.now()}` });
    expect(result.factors).toContain("MEDIUM_AMOUNT");
  });

  test("assess high amount creates alert", async () => {
    const entityId = `alert_aml_${Date.now()}`;
    await complianceService.assessTransactionRisk({ amount: "5000000", currency: "GHS", country: "GH", entityType: "USER", entityId });
    const alerts = await complianceService.listAMLAlerts({ status: "OPEN" });
    expect(alerts.length).toBeGreaterThan(0);
  });

  test("assess generates compliance audit", async () => {
    const entityId = `audit_aml_${Date.now()}`;
    await complianceService.assessTransactionRisk({ amount: "5000", currency: "GHS", country: "GH", entityType: "USER", entityId });
    const audit = await complianceService.listAudit({ action: "RISK_ASSESSMENT" });
    expect(audit.length).toBeGreaterThan(0);
  });
});

describe("Compliance — Extended Rules", () => {
  test("create AMOUNT_LIMIT rule", async () => {
    const id = await complianceService.createRule({ name: `amount_${Date.now()}`, ruleType: "AMOUNT_LIMIT", conditions: { max: 100000 }, action: "BLOCKED" });
    expect(id).toBeTruthy();
  });

  test("create VELOCITY_LIMIT rule", async () => {
    const id = await complianceService.createRule({ name: `velocity_${Date.now()}`, ruleType: "VELOCITY_LIMIT", conditions: { perHour: 10 }, action: "REVIEW_REQUIRED" });
    expect(id).toBeTruthy();
  });

  test("create COUNTRY_RESTRICTION rule", async () => {
    const id = await complianceService.createRule({ name: `country_${Date.now()}`, ruleType: "COUNTRY_RESTRICTION", jurisdiction: "XX", action: "BLOCKED" });
    expect(id).toBeTruthy();
  });

  test("create KYC_REQUIREMENT rule", async () => {
    const id = await complianceService.createRule({ name: `kyc_${Date.now()}`, ruleType: "KYC_REQUIREMENT", entityType: "MERCHANT", action: "REVIEW_REQUIRED" });
    expect(id).toBeTruthy();
  });

  test("create SANCTIONS_CHECK rule", async () => {
    const id = await complianceService.createRule({ name: `sanctions_${Date.now()}`, ruleType: "SANCTIONS_CHECK", action: "BLOCKED" });
    expect(id).toBeTruthy();
  });

  test("create PEP_CHECK rule", async () => {
    const id = await complianceService.createRule({ name: `pep_${Date.now()}`, ruleType: "PEP_CHECK", action: "ESCALATED" });
    expect(id).toBeTruthy();
  });

  test("create REPORTING rule", async () => {
    const id = await complianceService.createRule({ name: `reporting_${Date.now()}`, ruleType: "REPORTING", action: "APPROVED" });
    expect(id).toBeTruthy();
  });
});

describe("Compliance — Extended Jurisdictions", () => {
  for (const country of ["GH", "NG", "KE"]) {
    test(`create jurisdiction for ${country}`, async () => {
      const id = await complianceService.createJurisdiction({ country: `JC_${country}_${Date.now()}`, paymentLicenseRequired: true, kycRequirements: "STANDARD", allowedOperations: ["PAYMENT", "PAYOUT"] });
      expect(id).toBeTruthy();
    });
  }

  test("jurisdiction with ENHANCED KYC", async () => {
    const id = await complianceService.createJurisdiction({ country: `EK_${Date.now()}`, kycRequirements: "ENHANCED" });
    expect(id).toBeTruthy();
  });

  test("jurisdiction with RESTRICTED status", async () => {
    const country = `RS_${Date.now()}`;
    const id = await complianceService.createJurisdiction({ country, regulatoryStatus: "RESTRICTED" });
    const jp = await complianceService.getJurisdiction(country);
    expect(jp!.regulatoryStatus).toBe("RESTRICTED");
  });
});

describe("Compliance — Extended Licenses", () => {
  for (const type of ["PAYMENT_PROVIDER", "MONEY_TRANSFER", "EMI", "VASP", "BANKING"]) {
    test(`create ${type} license`, async () => {
      const id = await complianceService.createLicense({ country: "GH", licenseType: type, licenseNumber: `LIC/${type}/${Date.now()}` });
      expect(id).toBeTruthy();
    });
  }
});

describe("Compliance — Extended Reports", () => {
  for (const type of ["SAR", "CTR", "LIQUIDITY", "RESERVE", "PROVIDER", "MONTHLY", "QUARTERLY"]) {
    test(`generate ${type} report`, async () => {
      const id = await complianceService.generateReport({ reportType: type, period: "2024-06" });
      expect(id).toBeTruthy();
    });
  }

  test("report with jurisdiction", async () => {
    const id = await complianceService.generateReport({ reportType: "MONTHLY", period: "2024-07", jurisdiction: "GH" });
    expect(id).toBeTruthy();
  });

  test("report with data", async () => {
    const id = await complianceService.generateReport({ reportType: "LIQUIDITY", period: "2024-08", data: { totalVolume: "1000000", currencies: ["GHS", "NGN"] } });
    expect(id).toBeTruthy();
  });
});

describe("Compliance — Extended Attestations", () => {
  for (const currency of ["GHS", "NGN", "USD", "KES"]) {
    test(`create attestation for ${currency}`, async () => {
      const id = await complianceService.createAttestation({ currency, totalReserves: "1000000", availableLiquidity: "800000", lockedCollateral: "100000", insuranceCoverage: "100000", settlementExposure: "300000" });
      expect(id).toBeTruthy();
    });
  }

  test("attestation with risk score", async () => {
    const id = await complianceService.createAttestation({ currency: "EUR", totalReserves: "500000", availableLiquidity: "400000", lockedCollateral: "50000", insuranceCoverage: "50000", settlementExposure: "200000", riskScore: 15 });
    expect(id).toBeTruthy();
  });
});

describe("Compliance — Extended Investigations", () => {
  for (const type of ["AML", "FRAUD", "COMPLIANCE", "SANCTIONS", "DISPUTE"]) {
    test(`create ${type} investigation`, async () => {
      const id = await complianceService.createInvestigation({ caseType: type, title: `${type} Case`, priority: "MEDIUM" });
      expect(id).toBeTruthy();
    });
  }

  test("investigation with URGENT priority", async () => {
    const id = await complianceService.createInvestigation({ caseType: "FRAUD", title: "Urgent Fraud", priority: "URGENT" });
    expect(id).toBeTruthy();
  });

  test("investigation with AML alert link", async () => {
    const id = await complianceService.createInvestigation({ caseType: "AML", title: "AML Linked", amlAlertId: "alert_123" });
    expect(id).toBeTruthy();
  });
});
