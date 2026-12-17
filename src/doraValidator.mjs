/**
 * Deterministic EU DORA Register of Information (RoI) xBRL-CSV Validator.
 * Intercepts EBA ITS rejection codes: 103, 701, 702, 714, 805, 807, 808, 809.
 * Zero network calls, zero Playwright.
 */

const ENTITY_ID_RX = /^rs:[A-Za-z0-9]{20}\.(IND|CON)$/;
const ISO_DATE_RX = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY_RX = /^[A-Z]{3}$/;
const DEFAULT_REQUIRED_TEMPLATES = ['b_01.01', 'b_01.02', 'b_02.01', 'b_05.01'];

function splitCsvLines(csvText) {
  return String(csvText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((ln) => ln.trim().length > 0);
}

function splitCsvRow(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseTableCsv(csvText) {
  const lines = splitCsvLines(csvText);
  if (lines.length === 0) return { lines: [], headers: [], rows: [] };
  const headers = splitCsvRow(lines[0]);
  const rows = lines.slice(1).map((raw, idx) => {
    const cells = splitCsvRow(raw);
    const obj = {};
    headers.forEach((h, colIdx) => {
      obj[h] = cells[colIdx] ?? '';
    });
    return { lineNum: idx + 2, raw, cells, obj };
  });
  return { lines, headers, rows };
}

function extractTemplateIdFromFileName(fileName) {
  const base = String(fileName || '').replace(/\\/g, '/').split('/').pop() || '';
  return base.replace(/\.csv$/i, '').toLowerCase();
}

export function validateDoraStructure({
  reportsJson = null,
  parametersCsv = '',
  filingIndicatorsCsv = '',
  tables = {},
  requiredTemplates = DEFAULT_REQUIRED_TEMPLATES,
} = {}) {
  const findings = [];
  const ebaCodes = new Set();

  // 1. Error 103: package / report metadata consistency
  const docInfo = reportsJson && typeof reportsJson === 'object' ? reportsJson.documentInfo : null;
  const docType = String(docInfo?.documentType || '');
  const extArr = Array.isArray(docInfo?.extends) ? docInfo.extends : [];
  if (!docInfo || !docType.includes('xbrl-csv') || !extArr.some((u) => String(u).toLowerCase().includes('eba.europa.eu'))) {
    ebaCodes.add('103');
    findings.push({
      ebaErrorCode: '103',
      severity: 'CRITICAL',
      rule: 'EBA_103_PACKAGE_STRUCTURE_ERROR',
      target: 'META-INF/reports.json',
      detail: 'reportsJson lacks valid documentInfo.documentType ("xbrl-csv") or EBA DORA taxonomy "extends" URI.',
      fix: 'Ensure reports.json includes documentType "https://xbrl.org/2021/xbrl-csv" and EBA DORA module entry point.',
    });
  }

  // 2. Error 714: parameters.csv entityID, refPeriod, baseCurrency
  const paramParsed = parseTableCsv(parametersCsv);
  const paramMap = new Map();
  for (const r of paramParsed.rows) {
    const k = r.cells[0] || r.obj.name || '';
    const v = r.cells[1] || r.obj.value || '';
    if (k) paramMap.set(k, v);
  }
  const entityId = paramMap.get('entityID') || '';
  if (!ENTITY_ID_RX.test(entityId)) {
    ebaCodes.add('714');
    findings.push({
      ebaErrorCode: '714',
      severity: 'CRITICAL',
      rule: 'EBA_714_INVALID_ENTITY_ID',
      target: 'parameters.csv',
      detail: `entityID "${entityId || '(missing)'}" must match "rs:<20-char-LEI>.IND" or "rs:<20-char-LEI>.CON".`,
      fix: 'Format entityID strictly as rs:<20-character LEI>.IND (individual) or .CON (consolidated).',
    });
  }
  const refPeriod = paramMap.get('refPeriod') || '';
  if (!ISO_DATE_RX.test(refPeriod)) {
    ebaCodes.add('714');
    findings.push({
      ebaErrorCode: '714',
      severity: 'HIGH',
      rule: 'EBA_714_INVALID_REF_PERIOD',
      target: 'parameters.csv',
      detail: `refPeriod "${refPeriod || '(missing)'}" must use YYYY-MM-DD format.`,
      fix: 'Set refPeriod to exact reporting reference date (e.g. 2026-12-31).',
    });
  }
  const baseCur = paramMap.get('baseCurrency') || '';
  if (baseCur && !CURRENCY_RX.test(baseCur)) {
    ebaCodes.add('714');
    findings.push({
      ebaErrorCode: '714',
      severity: 'HIGH',
      rule: 'EBA_714_INVALID_BASE_CURRENCY',
      target: 'parameters.csv',
      detail: `baseCurrency "${baseCur}" must be a 3-letter ISO-4217 uppercase currency code.`,
      fix: 'Set baseCurrency to valid ISO code such as EUR.',
    });
  }

  // 3. Error 808: FilingIndicators.csv completeness
  const fiParsed = parseTableCsv(filingIndicatorsCsv);
  const declaredTrue = new Set();
  for (const r of fiParsed.rows) {
    const tpl = String(r.cells[0] || '').toLowerCase();
    const rep = String(r.cells[1] || '').toLowerCase();
    if (tpl && rep === 'true') declaredTrue.add(tpl);
  }

  const submittedTemplates = Object.keys(tables || {}).map(extractTemplateIdFromFileName);
  const expectedSet = new Set([
    ...(Array.isArray(requiredTemplates) ? requiredTemplates.map((t) => String(t).toLowerCase()) : []),
    ...submittedTemplates,
  ]);
  for (const tpl of expectedSet) {
    if (!declaredTrue.has(tpl)) {
      ebaCodes.add('808');
      findings.push({
        ebaErrorCode: '808',
        severity: 'CRITICAL',
        rule: 'EBA_808_MISSING_FILING_INDICATOR',
        target: `FilingIndicators.csv (${tpl})`,
        detail: `Template "${tpl}" is missing or not marked "true" in FilingIndicators.csv (EBA requires "true" even for empty tables).`,
        fix: `Add row "${tpl},true" to FilingIndicators.csv.`,
      });
    }
  }

  // 4. Error 701 / 702 / 809: trailing commas, column count alignment, DPM lowercase header columns
  const tableNames = Object.keys(tables || {});
  for (const fileName of tableNames) {
    const csvText = String(tables[fileName] || '');
    const parsed = parseTableCsv(csvText);
    if (parsed.headers.length === 0) {
      ebaCodes.add('701');
      findings.push({
        ebaErrorCode: '701',
        severity: 'CRITICAL',
        rule: 'EBA_701_EMPTY_TABLE_FILE',
        target: fileName,
        detail: `Table "${fileName}" contains 0 header rows.`,
        fix: 'Include the mandatory DPM lowercase header line even if the table has 0 data rows.',
      });
      continue;
    }

    // Check lowercase DPM column alignment (Error 809 / 702)
    const malformedHeaders = parsed.headers.filter((h) => !/^[a-z0-9_]+$/.test(h) || /[A-Z]/.test(h));
    if (malformedHeaders.length > 0) {
      ebaCodes.add('809');
      findings.push({
        ebaErrorCode: '809',
        severity: 'CRITICAL',
        rule: 'EBA_809_NON_CANONICAL_DPM_HEADER',
        target: `${fileName} headers`,
        detail: `Header columns [${malformedHeaders.join(', ')}] contain uppercase or non-DPM characters (must be lowercase e.g. c0010, c0020, c0031).`,
        fix: 'Convert header codes strictly to lowercase EBA DPM column identifiers.',
      });
    }

    const lowerBase = fileName.toLowerCase();
    if (lowerBase.includes('b_03.03') && !parsed.headers.includes('c0031') && parsed.headers.includes('c0030')) {
      ebaCodes.add('702');
      findings.push({
        ebaErrorCode: '702',
        severity: 'HIGH',
        rule: 'EBA_702_B0303_C0031_MISMATCH',
        target: fileName,
        detail: 'Known EBA DORA 4.0 quirk: b_03.03 expects column "c0031" (not legacy "c0030").',
        fix: 'Rename b_03.03 column code "c0030" to "c0031".',
      });
    }

    parsed.lines.forEach((rawLine, lineIdx) => {
      if (rawLine.trimEnd().endsWith(',')) {
        ebaCodes.add('701');
        findings.push({
          ebaErrorCode: '701',
          severity: 'CRITICAL',
          rule: 'EBA_701_TRAILING_COMMA',
          target: `${fileName}:line-${lineIdx + 1}`,
          detail: `Line ${lineIdx + 1} in "${fileName}" ends with a stray trailing comma (common Excel CSV export artifact triggering EBA 701/702).`,
          fix: 'Strip trailing commas from header and every data row.',
        });
      }
      if (lineIdx > 0) {
        const cols = splitCsvRow(rawLine);
        if (cols.length !== parsed.headers.length) {
          ebaCodes.add('702');
          findings.push({
            ebaErrorCode: '702',
            severity: 'CRITICAL',
            rule: 'EBA_702_COLUMN_COUNT_MISMATCH',
            target: `${fileName}:line-${lineIdx + 1}`,
            detail: `Row ${lineIdx + 1} has ${cols.length} column(s), expected ${parsed.headers.length}.`,
            fix: 'Quote embedded commas or align row cell counts with header.',
          });
        }
      }
    });
  }

  return {
    tablesChecked: tableNames.length,
    ebaCodesTriggered: Array.from(ebaCodes).sort(),
    findings,
  };
}

export function validateDoraForeignKeys({ tables = {} } = {}) {
  const findings = [];
  const ebaCodes = new Set();
  const parsedMap = new Map();

  for (const [rawName, csvText] of Object.entries(tables || {})) {
    const key = extractTemplateIdFromFileName(rawName);
    parsedMap.set(key, parseTableCsv(csvText));
  }

  const getKeySet = (tpl, colName) => {
    const t = parsedMap.get(tpl);
    if (!t) return null;
    const set = new Set();
    for (const r of t.rows) {
      const val = String(r.obj[colName] || '').trim();
      if (val) set.add(val);
    }
    return set;
  };

  let foreignKeysChecked = 0;
  const masterContracts = getKeySet('b_02.01', 'c0010');
  const masterProviders = getKeySet('b_05.01', 'c0010');
  const masterEntities = new Set([
    ...(getKeySet('b_01.02', 'c0010') || []),
    ...(getKeySet('b_01.03', 'c0010') || []),
  ]);

  const checkFk = (childTpl, childCol, parentSet, parentDesc, code) => {
    const t = parsedMap.get(childTpl);
    if (!t || !parentSet) return;
    for (const r of t.rows) {
      const val = String(r.obj[childCol] || '').trim();
      if (!val) continue;
      foreignKeysChecked += 1;
      if (!parentSet.has(val)) {
        ebaCodes.add(code);
        findings.push({
          ebaErrorCode: code,
          severity: 'CRITICAL',
          rule: `EBA_${code}_ORPHAN_FOREIGN_KEY`,
          target: `${childTpl}.csv:line-${r.lineNum} (${childCol}=${val})`,
          detail: `Foreign key "${val}" in ${childTpl} (${childCol}) is missing from parent table ${parentDesc}.`,
          fix: `Register "${val}" in ${parentDesc} or remove orphaned reference in ${childTpl}.csv.`,
        });
      }
    }
  };

  checkFk('b_02.02', 'c0010', masterContracts, 'b_02.01 (Master Contracts)', '805');
  checkFk('b_02.03', 'c0010', masterContracts, 'b_02.01 (Master Contracts)', '805');
  checkFk('b_03.01', 'c0010', masterContracts, 'b_02.01 (Master Contracts)', '805');
  checkFk('b_03.02', 'c0010', masterContracts, 'b_02.01 (Master Contracts)', '807');
  checkFk('b_02.02', 'c0030', masterProviders, 'b_05.01 (ICT Third-Party Providers)', '805');
  checkFk('b_05.02', 'c0010', masterProviders, 'b_05.01 (ICT Third-Party Providers)', '807');
  if (masterEntities.size > 0) {
    checkFk('b_02.02', 'c0020', masterEntities, 'b_01.02/b_01.03 (Entities/Branches)', '805');
  }

  return {
    foreignKeysChecked,
    ebaCodesTriggered: Array.from(ebaCodes).sort(),
    findings,
  };
}

export async function executeDoraValidation(payload = {}, { mode = 'batch_all', ppeBilling = null } = {}) {
  const findings = [];
  const codeSet = new Set();
  let tablesChecked = 0;
  let foreignKeysChecked = 0;

  if (mode === 'batch_all' || mode === 'dora-roi-structure-validate') {
    if (ppeBilling) {
      const ch = await ppeBilling.charge('dora-roi-structure-validate', 1);
      if (ch.eventChargeLimitReached) {
        return { mode, verdict: 'HALTED_BY_CHARGE_LIMIT', ebaErrorCodesTriggered: [], tablesChecked: 0, foreignKeysChecked: 0, findings: [] };
      }
    }
    const sRes = validateDoraStructure(payload);
    tablesChecked = sRes.tablesChecked;
    sRes.ebaCodesTriggered.forEach((c) => codeSet.add(c));
    findings.push(...sRes.findings);
  }

  if (mode === 'batch_all' || mode === 'dora-roi-fk-integrity-audit') {
    if (ppeBilling) {
      const ch = await ppeBilling.charge('dora-roi-fk-integrity-audit', 1);
      if (ch.eventChargeLimitReached) {
        return {
          mode,
          verdict: 'HALTED_BY_CHARGE_LIMIT',
          ebaErrorCodesTriggered: Array.from(codeSet).sort(),
          tablesChecked,
          foreignKeysChecked: 0,
          findings,
        };
      }
    }
    const fkRes = validateDoraForeignKeys(payload);
    foreignKeysChecked = fkRes.foreignKeysChecked;
    fkRes.ebaCodesTriggered.forEach((c) => codeSet.add(c));
    findings.push(...fkRes.findings);
  }

  const critCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const highCount = findings.filter((f) => f.severity === 'HIGH').length;
  const verdict = critCount > 0 ? 'REJECTED_BY_EBA_RULES' : highCount > 0 ? 'ACTION_REQUIRED' : 'EBA_READY_PASS';

  return {
    mode,
    standard: 'EU DORA (Regulation (EU) 2022/2554) RoI xBRL-CSV EBA ITS Rules',
    verdict,
    ebaErrorCodesTriggered: Array.from(codeSet).sort(),
    tablesChecked,
    foreignKeysChecked,
    findings,
    offlineProExportUrl: 'https://tryouraitools.com/kit/',
  };
}
