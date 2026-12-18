# EU DORA RoI xBRL-CSV Validator (Pay-Per-Event + MCP Server)

[![Glama MCP Server](https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp/badges/score.svg)](https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp)

> 🔍 **Glama MCP Listing & Inspector**: Browse tool schemas, inspect quality checks, or test live via [Glama MCP Inspector](https://glama.ai/mcp/inspector) on [https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp](https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp).

Zero-Playwright deterministic validator for **EU Digital Operational Resilience Act (DORA)** Register of Information (`xBRL-CSV`) reporting packages prior to EBA / National Competent Authority (NCA) submission.

- ⚡ **Validate DORA RoI xBRL-CSV Packages in 60s (Free Zero-Upload Sandbox)**: [DORA RoI Validator (`tryouraitools.com`)](https://tryouraitools.com/tools/dora-roi-validator/) · [Compliance Hub (`/kit/`)](https://tryouraitools.com/kit/)
- 🔑 **Offline DORA Auto-Patch & Pro Suite (One-Time Commercial License)**: [**Buy `DR1` Pro (`$89` Creem)**](https://www.creem.io/product/prod_2Apu7R06Y8hHMu5RfypAgT) · [**EU DORA RoI xBRL-CSV Pre-Flight Kit (`$89` Gumroad)**](https://9062378722276.gumroad.com/l/2027-eu-dora-roi-xbrl-csv-preflight-kit) · [**Buy `BP1` All-Access Suite (`$149` Creem)**](https://www.creem.io/product/prod_4IW32tBICwiOF5P6j1QdEG) · [Enterprise Agentic Ops & MCP Security Kit (`$99` Gumroad)](https://9062378722276.gumroad.com/l/enterprise-agentic-ops-mcp-security-kit)

## Intercepted EBA Rejection Codes

- **Error `103`**: Missing or malformed `reports.json` `xbrl-csv` documentType / EBA DORA taxonomy URI.
- **Error `714`**: Invalid `parameters.csv` `entityID` (enforces `rs:<20-char-LEI>.IND` or `.CON`), `refPeriod` (`YYYY-MM-DD`), and ISO-4217 `baseCurrency`.
- **Error `701` / `702` / `809`**: Trailing commas from Excel exports, row/header column count mismatches, non-canonical uppercase DPM column headers (`c0010`), and known `b_03.03` `c0031` schema alignment traps.
- **Error `808`**: Unregistered templates omitted from `FilingIndicators.csv` (`reported=true` required even for header-only empty tables).
- **Error `805` / `807`**: Cross-table foreign-key graph failures linking contracts (`b_02.02`, `b_02.03`, `b_03.01`, `b_03.02`) and subcontractor hierarchies (`b_05.02`) back to `b_02.01`, `b_05.01`, and `b_01.02`/`b_01.03`.

## Pay-Per-Event Pricing

| Event | Trigger | Default Price |
| :--- | :--- | ---: |
| `actor-start` | Actor run or MCP initialization | `$0.0005` |
| `dora-roi-structure-validate` | Structure, parameters, indicators & CSV syntax | `$0.005` |
| `dora-roi-fk-integrity-audit` | Cross-table foreign key relational graph | `$0.005` |

Need offline ZIP auto-patching and signed QSA/DORA readiness PDFs? Visit <https://tryouraitools.com/kit/>.
