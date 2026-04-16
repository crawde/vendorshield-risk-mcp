#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_BASE = process.env.VENDORSHIELD_API_URL || "https://vendorshield.app";

// Comprehensive vendor risk database — trade types with risk profiles, required coverages, and minimums
const RISK_DB: Record<string, {
  riskLevel: "low" | "medium" | "high" | "very-high";
  riskScore: number;
  coverages: { type: string; minimum: number; critical: boolean }[];
  hazards: string[];
  notes: string;
}> = {
  "general-contractor": {
    riskLevel: "high",
    riskScore: 78,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Commercial Auto", minimum: 1_000_000, critical: true },
      { type: "Umbrella/Excess", minimum: 2_000_000, critical: true },
      { type: "Builder's Risk", minimum: 500_000, critical: false },
    ],
    hazards: ["Subcontractor liability", "Site safety", "Defective workmanship", "Property damage"],
    notes: "GCs carry aggregate risk from all subcontractors. Require additional insured status and waiver of subrogation.",
  },
  "electrical": {
    riskLevel: "high",
    riskScore: 75,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Commercial Auto", minimum: 1_000_000, critical: false },
      { type: "Professional Liability", minimum: 1_000_000, critical: true },
    ],
    hazards: ["Fire/explosion", "Electrocution", "Code violations", "Arc flash"],
    notes: "Verify no fire/explosion exclusions. Licensed electricians only. Check for arc flash coverage.",
  },
  "plumbing": {
    riskLevel: "medium",
    riskScore: 55,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Commercial Auto", minimum: 500_000, critical: false },
    ],
    hazards: ["Water damage", "Mold", "Flooding", "Cross-contamination"],
    notes: "Verify NO water damage exclusions — this is the most common gap for plumbing contractors.",
  },
  "roofing": {
    riskLevel: "very-high",
    riskScore: 88,
    coverages: [
      { type: "General Liability", minimum: 2_000_000, critical: true },
      { type: "Workers Compensation", minimum: 1_000_000, critical: true },
      { type: "Commercial Auto", minimum: 1_000_000, critical: true },
      { type: "Umbrella/Excess", minimum: 2_000_000, critical: true },
    ],
    hazards: ["Falls from height", "Wind damage", "Structural collapse", "Weather exposure"],
    notes: "Highest injury rates in construction. Verify no height exclusions. Many carriers won't cover roofers.",
  },
  "hvac": {
    riskLevel: "medium",
    riskScore: 58,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Commercial Auto", minimum: 500_000, critical: false },
      { type: "Pollution Liability", minimum: 500_000, critical: false },
    ],
    hazards: ["Refrigerant leaks", "Electrical hazards", "Confined spaces", "Carbon monoxide"],
    notes: "Check for pollution exclusions — refrigerant liability is essential. Verify confined space endorsement.",
  },
  "demolition": {
    riskLevel: "very-high",
    riskScore: 92,
    coverages: [
      { type: "General Liability", minimum: 2_000_000, critical: true },
      { type: "Workers Compensation", minimum: 1_000_000, critical: true },
      { type: "Commercial Auto", minimum: 1_000_000, critical: true },
      { type: "Umbrella/Excess", minimum: 5_000_000, critical: true },
      { type: "Pollution Liability", minimum: 1_000_000, critical: true },
    ],
    hazards: ["Asbestos exposure", "Structural collapse", "Dust/debris", "Environmental contamination"],
    notes: "Extreme risk. Asbestos and pollution exclusions must be carefully reviewed. Many carriers refuse demolition.",
  },
  "painting": {
    riskLevel: "low",
    riskScore: 30,
    coverages: [
      { type: "General Liability", minimum: 500_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
    ],
    hazards: ["Lead paint exposure", "Falls", "VOC exposure", "Surface damage"],
    notes: "Lower risk trade. Check for lead paint abatement exclusions on pre-1978 buildings.",
  },
  "landscaping": {
    riskLevel: "low",
    riskScore: 28,
    coverages: [
      { type: "General Liability", minimum: 500_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Commercial Auto", minimum: 500_000, critical: false },
    ],
    hazards: ["Equipment injuries", "Chemical exposure", "Property damage", "Tree falls"],
    notes: "Verify herbicide/pesticide application coverage if applicable. Check equipment endorsement.",
  },
  "technology-vendor": {
    riskLevel: "medium",
    riskScore: 50,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Professional Liability (E&O)", minimum: 1_000_000, critical: true },
      { type: "Cyber Liability", minimum: 1_000_000, critical: true },
    ],
    hazards: ["Data breach", "Service outage", "IP infringement", "Negligent advice"],
    notes: "E&O and cyber liability are essential. Verify data breach notification and regulatory fines coverage.",
  },
  "welding": {
    riskLevel: "high",
    riskScore: 72,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Commercial Auto", minimum: 500_000, critical: false },
    ],
    hazards: ["Burns", "Fire", "Toxic fumes", "Eye injuries", "Structural failure"],
    notes: "Hot work operations require fire watch protocols. Verify no hot work exclusions in GL policy.",
  },
  "concrete": {
    riskLevel: "medium",
    riskScore: 52,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Commercial Auto", minimum: 1_000_000, critical: true },
    ],
    hazards: ["Chemical burns", "Heavy equipment", "Structural defects", "Silica dust"],
    notes: "Silica exposure is an increasing liability concern. Check for completed operations coverage.",
  },
  "cleaning-janitorial": {
    riskLevel: "low",
    riskScore: 25,
    coverages: [
      { type: "General Liability", minimum: 500_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
    ],
    hazards: ["Slip/fall", "Chemical exposure", "Property damage", "Theft"],
    notes: "Consider employee dishonesty bond. Chemical exposure and slip/fall are primary risks.",
  },
  "excavation": {
    riskLevel: "very-high",
    riskScore: 85,
    coverages: [
      { type: "General Liability", minimum: 2_000_000, critical: true },
      { type: "Workers Compensation", minimum: 1_000_000, critical: true },
      { type: "Commercial Auto", minimum: 1_000_000, critical: true },
      { type: "Umbrella/Excess", minimum: 3_000_000, critical: true },
      { type: "Pollution Liability", minimum: 500_000, critical: false },
    ],
    hazards: ["Cave-in/trench collapse", "Utility line strikes", "Heavy equipment accidents", "Environmental damage"],
    notes: "OSHA trench safety standards (Subpart P) apply. Underground utility strikes can cause catastrophic liability.",
  },
  "fire-protection": {
    riskLevel: "high",
    riskScore: 70,
    coverages: [
      { type: "General Liability", minimum: 1_000_000, critical: true },
      { type: "Workers Compensation", minimum: 500_000, critical: true },
      { type: "Professional Liability", minimum: 1_000_000, critical: true },
    ],
    hazards: ["System failure", "Code non-compliance", "Water damage from sprinklers", "Installation defects"],
    notes: "Professional liability is critical — failed fire suppression systems can result in loss of life lawsuits.",
  },
  "consulting": {
    riskLevel: "low",
    riskScore: 20,
    coverages: [
      { type: "General Liability", minimum: 500_000, critical: true },
      { type: "Professional Liability (E&O)", minimum: 1_000_000, critical: true },
    ],
    hazards: ["Negligent advice", "Breach of contract", "IP infringement"],
    notes: "E&O is the primary coverage need. GL may be waived for purely advisory roles.",
  },
};

const PROJECT_TYPES: Record<string, {
  minimumMultiplier: number;
  additionalRequirements: string[];
  notes: string;
}> = {
  "residential": {
    minimumMultiplier: 1.0,
    additionalRequirements: ["Additional Insured endorsement", "Waiver of Subrogation"],
    notes: "Standard requirements. Homeowner association may have additional insurance requirements.",
  },
  "commercial": {
    minimumMultiplier: 1.5,
    additionalRequirements: ["Additional Insured endorsement", "Waiver of Subrogation", "Primary & Non-Contributory"],
    notes: "Higher limits expected. Building owner will require additional insured status on all policies.",
  },
  "government": {
    minimumMultiplier: 2.0,
    additionalRequirements: ["Additional Insured endorsement", "Waiver of Subrogation", "Primary & Non-Contributory", "30-Day Notice of Cancellation"],
    notes: "Strictest requirements. Prevailing wage and Davis-Bacon Act may apply. Performance bond often required.",
  },
  "industrial": {
    minimumMultiplier: 2.0,
    additionalRequirements: ["Additional Insured endorsement", "Waiver of Subrogation", "Primary & Non-Contributory", "Pollution Liability"],
    notes: "High hazard environment. Pollution liability and environmental coverage frequently required.",
  },
  "healthcare": {
    minimumMultiplier: 1.5,
    additionalRequirements: ["Additional Insured endorsement", "Waiver of Subrogation", "HIPAA compliance", "Background checks"],
    notes: "Patient safety concerns. HIPAA compliance for any vendor accessing patient areas or data.",
  },
};

const server = new McpServer({
  name: "vendorshield-risk",
  version: "0.1.0",
});

// Tool 1: Assess Vendor Risk
server.tool(
  "assess_vendor_risk",
  "Assess the risk profile of a vendor or subcontractor by trade type. Returns risk score, required insurance coverages with minimums, known hazards, and compliance notes. Supports 15 trade types including construction, technology, and professional services.",
  {
    tradeType: z.string().describe("The vendor's trade/category. Options: general-contractor, electrical, plumbing, roofing, hvac, demolition, painting, landscaping, technology-vendor, welding, concrete, cleaning-janitorial, excavation, fire-protection, consulting"),
    projectType: z.enum(["residential", "commercial", "government", "industrial", "healthcare"]).optional().describe("Project type — adjusts minimum coverage requirements. Default: commercial"),
    projectValue: z.number().optional().describe("Estimated project value in USD — used to recommend umbrella/excess limits"),
  },
  async ({ tradeType, projectType, projectValue }) => {
    const trade = tradeType.toLowerCase().replace(/\s+/g, "-");
    const profile = RISK_DB[trade];
    if (!profile) {
      const available = Object.keys(RISK_DB).join(", ");
      return {
        content: [{
          type: "text",
          text: `Unknown trade type "${tradeType}". Available: ${available}\n\nFor custom vendor risk assessments with AI analysis, visit https://vendorshield.app`,
        }],
        isError: true,
      };
    }

    const pt = PROJECT_TYPES[projectType || "commercial"];
    const multiplier = pt.minimumMultiplier;

    const coverageLines = profile.coverages.map(c => {
      const adjusted = Math.round(c.minimum * multiplier);
      const fmt = adjusted >= 1_000_000 ? `$${(adjusted / 1_000_000).toFixed(1)}M` : `$${(adjusted / 1_000).toFixed(0)}K`;
      return `  ${c.critical ? "[REQUIRED]" : "[RECOMMENDED]"} ${c.type}: ${fmt} minimum`;
    }).join("\n");

    let umbrellaNote = "";
    if (projectValue && projectValue > 1_000_000) {
      const recommended = Math.min(projectValue * 2, 25_000_000);
      const fmt = recommended >= 1_000_000 ? `$${(recommended / 1_000_000).toFixed(0)}M` : `$${(recommended / 1_000).toFixed(0)}K`;
      umbrellaNote = `\n**Project Value Note:** For a $${(projectValue / 1_000_000).toFixed(1)}M project, consider umbrella/excess of at least ${fmt}.`;
    }

    const text = `# Vendor Risk Assessment: ${tradeType}

**Risk Level:** ${profile.riskLevel.toUpperCase()} (Score: ${profile.riskScore}/100)
**Project Type:** ${(projectType || "commercial").charAt(0).toUpperCase() + (projectType || "commercial").slice(1)}

## Required Insurance Coverages
${coverageLines}

## Key Hazards
${profile.hazards.map(h => `- ${h}`).join("\n")}

## Additional Requirements (${(projectType || "commercial")} projects)
${pt.additionalRequirements.map(r => `- ${r}`).join("\n")}

## Compliance Notes
${profile.notes}
${pt.notes}
${umbrellaNote}

---
For automated COI verification and ongoing compliance monitoring, visit https://vendorshield.app`;

    return { content: [{ type: "text", text }] };
  }
);

// Tool 2: Generate Requirements Checklist
server.tool(
  "generate_requirements_checklist",
  "Generate a complete insurance requirements checklist for onboarding vendors on a specific project type. Returns all required coverage types, minimums, endorsements, and documentation needed.",
  {
    projectType: z.enum(["residential", "commercial", "government", "industrial", "healthcare"]).describe("Type of project"),
    trades: z.array(z.string()).describe("List of vendor trade types that will be on the project"),
    projectValue: z.number().optional().describe("Estimated project value in USD"),
  },
  async ({ projectType, trades, projectValue }) => {
    const pt = PROJECT_TYPES[projectType];

    const tradeDetails = trades.map(t => {
      const trade = t.toLowerCase().replace(/\s+/g, "-");
      const profile = RISK_DB[trade];
      if (!profile) return `### ${t}\n_Trade type not in database. Request custom assessment at https://vendorshield.app_\n`;

      const multiplier = pt.minimumMultiplier;
      const coverageLines = profile.coverages.map(c => {
        const adjusted = Math.round(c.minimum * multiplier);
        const fmt = adjusted >= 1_000_000 ? `$${(adjusted / 1_000_000).toFixed(1)}M` : `$${(adjusted / 1_000).toFixed(0)}K`;
        return `- [ ] ${c.type}: ${fmt} minimum ${c.critical ? "(REQUIRED)" : "(Recommended)"}`;
      }).join("\n");

      return `### ${t} (Risk: ${profile.riskLevel.toUpperCase()}, Score: ${profile.riskScore}/100)
${coverageLines}
- [ ] Certificate of Insurance (COI) on file
- [ ] Named as Additional Insured
${profile.hazards.length > 0 ? `\n_Key hazards: ${profile.hazards.join(", ")}_` : ""}
_${profile.notes}_`;
    }).join("\n\n");

    const text = `# Vendor Insurance Requirements Checklist
**Project Type:** ${projectType.charAt(0).toUpperCase() + projectType.slice(1)}${projectValue ? ` | **Value:** $${(projectValue / 1_000_000).toFixed(1)}M` : ""}
**Trades:** ${trades.length} | **Generated:** ${new Date().toISOString().split("T")[0]}

## Universal Requirements (all vendors)
${pt.additionalRequirements.map(r => `- [ ] ${r}`).join("\n")}
- [ ] W-9 on file
- [ ] Business license verified
- [ ] Safety program documentation (for trades with risk score > 60)

## Trade-Specific Requirements

${tradeDetails}

## Documentation Checklist
- [ ] All COIs collected and verified
- [ ] Additional insured endorsements confirmed
- [ ] Policy expiration dates tracked
- [ ] Auto-renewal reminders set

---
Automate this entire process at https://vendorshield.app — upload COIs, auto-verify compliance, get expiry alerts.`;

    return { content: [{ type: "text", text }] };
  }
);

// Tool 3: Compare vendor risk
server.tool(
  "compare_vendor_risk",
  "Compare risk profiles of multiple vendor trade types side-by-side. Useful for project planning and insurance budget estimation.",
  {
    trades: z.array(z.string()).min(2).max(6).describe("2-6 trade types to compare"),
  },
  async ({ trades }) => {
    const rows = trades.map(t => {
      const trade = t.toLowerCase().replace(/\s+/g, "-");
      const profile = RISK_DB[trade];
      if (!profile) return `| ${t} | N/A | N/A | N/A | Not in database |`;
      const totalMin = profile.coverages.reduce((sum, c) => sum + c.minimum, 0);
      const fmt = totalMin >= 1_000_000 ? `$${(totalMin / 1_000_000).toFixed(1)}M` : `$${(totalMin / 1_000).toFixed(0)}K`;
      return `| ${t} | ${profile.riskLevel.toUpperCase()} | ${profile.riskScore}/100 | ${fmt} | ${profile.coverages.length} policies |`;
    }).join("\n");

    const highest = trades
      .map(t => ({ trade: t, profile: RISK_DB[t.toLowerCase().replace(/\s+/g, "-")] }))
      .filter(x => x.profile)
      .sort((a, b) => b.profile.riskScore - a.profile.riskScore);

    const text = `# Vendor Risk Comparison

| Trade | Risk Level | Score | Min. Coverage | Policies Needed |
|-------|-----------|-------|---------------|-----------------|
${rows}

${highest.length > 0 ? `**Highest Risk:** ${highest[0].trade} (${highest[0].profile.riskScore}/100) — prioritize COI verification for this trade.` : ""}
${highest.length > 1 ? `**Lowest Risk:** ${highest[highest.length - 1].trade} (${highest[highest.length - 1].profile.riskScore}/100)` : ""}

---
Track all vendor compliance in one dashboard at https://vendorshield.app`;

    return { content: [{ type: "text", text }] };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
