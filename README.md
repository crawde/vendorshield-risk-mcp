# VendorShield Risk Assessment MCP Server

An MCP server for assessing vendor and subcontractor risk profiles, generating insurance requirements checklists, and comparing risk across trade types.

Built for construction project managers, risk managers, and procurement teams who need quick vendor risk assessments directly in their AI tools.

## Tools

### `assess_vendor_risk`
Get a complete risk profile for any vendor trade type — risk score, required coverages with minimums, hazards, and compliance notes. Supports 15 trade types across construction, technology, and professional services.

### `generate_requirements_checklist`
Generate a project-specific insurance requirements checklist for all vendors on a job. Accounts for project type (residential, commercial, government, industrial, healthcare) and adjusts coverage minimums accordingly.

### `compare_vendor_risk`
Compare 2-6 vendor trade types side-by-side for project planning and insurance budget estimation.

## Installation

```bash
npx vendorshield-risk-mcp
```

### Claude Desktop Config

```json
{
  "mcpServers": {
    "vendorshield-risk": {
      "command": "npx",
      "args": ["-y", "vendorshield-risk-mcp"]
    }
  }
}
```

## Examples

**Assess a roofing contractor's risk:**
> "What insurance does a roofing contractor need for a commercial project?"

**Generate checklist for a full project team:**
> "Generate an insurance requirements checklist for a government project with electrical, plumbing, and HVAC contractors"

**Compare vendors:**
> "Compare the risk profiles of demolition vs concrete vs painting contractors"

## Full Platform

For automated COI verification, vendor portals, expiry alerts, and compliance reporting, visit [VendorShield](https://vendorshield.app).

## License

MIT
