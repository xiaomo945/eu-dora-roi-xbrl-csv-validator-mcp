# EU DORA RoI xBRL-CSV Validator (Pay-Per-Event + MCP Server)

[![Glama MCP Server](https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp/badges/score.svg)](https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp)

> 🔍 **Glama MCP Listing & Inspector**: Browse tool schemas, inspect quality checks, or test live via [Glama MCP Inspector](https://glama.ai/mcp/inspector) on [https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp](https://glama.ai/mcp/servers/xiaomo945/eu-dora-roi-xbrl-csv-validator-mcp).

Zero-Playwright deterministic validator for **EU Digital Operational Resilience Act (DORA)** Register of Information (`xBRL-CSV`) reporting packages prior to EBA / National Competent Authority (NCA) submission.

- **Try the free browser precheck:** [Open the DORA RoI Validator](https://tryouraitools.com/tools/dora-roi-validator/) and load a built-in example to see how validation findings are reported before opening your own ZIP.
- **DR1 Pro · $89 one-time:** [Open the standalone purchase option](https://tryouraitools.com/tools/dora-roi-validator/#pro-upgrade) for the offline ZIP repair and readiness-report features. The precheck supports filing preparation; it does not guarantee acceptance by a competent authority.

## Already purchased DR1?

Return to the [DORAVault activation section](https://tryouraitools.com/tools/dora-roi-validator/#pro-upgrade). It accepts your DR1 license key or the Creem checkout ID associated with your paid order. If you cannot locate either, contact the support address shown on the product page with your order reference. Keep license keys and bank files out of public issues and do not make another purchase to recover access.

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
