import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { executeDoraValidation, validateDoraForeignKeys, validateDoraStructure } from '../src/doraValidator.mjs';
import { handleMcpJsonRpc } from '../src/mcpServer.mjs';
import { runDoraActor } from '../src/main.mjs';

test('DORA structure validator catches EBA errors 103, 701, 702, 714, 808 & 809', () => {
  const res = validateDoraStructure({
    reportsJson: { documentInfo: { documentType: 'invalid' } },
    parametersCsv: 'name,value\nentityID,BAD-LEI\nrefPeriod,2026/12/31\n',
    filingIndicatorsCsv: 'templateID,reported\nb_01.01,true\n',
    tables: {
      'b_02.01.csv': 'C0010,c0020,\nCTR-1,CLOUD,\n',
      'b_03.03.csv': 'c0010,c0030\nCTR-1,ENT-1\n',
    },
    requiredTemplates: ['b_01.01', 'b_01.02', 'b_02.01'],
  });

  const codes = new Set(res.ebaCodesTriggered);
  assert.ok(codes.has('103'));
  assert.ok(codes.has('701'));
  assert.ok(codes.has('702'));
  assert.ok(codes.has('714'));
  assert.ok(codes.has('808'));
  assert.ok(codes.has('809'));
});

test('DORA foreign-key graph validator detects orphan keys (Error 805 & 807)', () => {
  const res = validateDoraForeignKeys({
    tables: {
      'b_01.02.csv': 'c0010,c0020\nENT-01,LEI-1\n',
      'b_02.01.csv': 'c0010,c0020\nCTR-100,SAAS\n',
      'b_02.02.csv': 'c0010,c0020,c0030\nCTR-MISSING,ENT-01,PRV-MISSING\n',
      'b_05.01.csv': 'c0010,c0020\nPRV-01,Vendor A\n',
      'b_05.02.csv': 'c0010,c0020\nPRV-SUB-ORPHAN,Subcontractor B\n',
    },
  });

  const codes = new Set(res.ebaCodesTriggered);
  assert.ok(codes.has('805'));
  assert.ok(codes.has('807'));
  assert.equal(res.findings.length, 3);
});

test('DORA clean RoI package passes EBA rules and enforces PPE charge limit', async () => {
  const cleanPayload = {
    mode: 'batch_all',
    reportsJson: {
      documentInfo: {
        documentType: 'https://xbrl.org/2021/xbrl-csv',
        extends: ['https://www.eba.europa.eu/eu/fr/xbrl/crr/fws/dora/4.0/mod/dora.json'],
      },
    },
    parametersCsv: 'name,value\nentityID,rs:549300DEMO1234567890.CON\nrefPeriod,2026-12-31\nbaseCurrency,EUR\n',
    filingIndicatorsCsv: 'templateID,reported\nb_01.01,true\nb_01.02,true\nb_02.01,true\nb_02.02,true\nb_05.01,true\n',
    tables: {
      'b_01.02.csv': 'c0010,c0020\nENT-01,LEI-549300DEMO1234567890\n',
      'b_02.01.csv': 'c0010,c0020\nCTR-100,CLOUD-OPS\n',
      'b_02.02.csv': 'c0010,c0020,c0030\nCTR-100,ENT-01,PRV-01\n',
      'b_05.01.csv': 'c0010,c0020\nPRV-01,Vendor Alpha GmbH\n',
    },
    requiredTemplates: ['b_01.01', 'b_01.02', 'b_02.01', 'b_05.01'],
  };

  const passRes = await executeDoraValidation(cleanPayload, { mode: 'batch_all' });
  assert.equal(passRes.verdict, 'EBA_READY_PASS');
  assert.equal(passRes.findings.length, 0);

  const tmpStorage = fs.mkdtempSync(path.join(os.tmpdir(), 'dora-actor-'));
  try {
    const mockSdk = {
      async init() {},
      async charge({ eventName }) {
        return { eventChargeLimitReached: eventName === 'dora-roi-structure-validate' };
      },
      async pushData() {},
      async setValue() {},
      async exit() {},
    };
    const out = await runDoraActor({ input: cleanPayload, storageDir: tmpStorage, actorSdk: mockSdk });
    assert.equal(out.ppeSummary.haltedByChargeLimit, true);
    assert.equal(out.results[0].verdict, 'HALTED_BY_CHARGE_LIMIT');
  } finally {
    fs.rmSync(tmpStorage, { recursive: true, force: true });
  }
});

test('DORA MCP JSON-RPC initialize, tools/list, and tools/call execute cleanly', async () => {
  const initRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize' });
  assert.equal(initRes.result.serverInfo.name, 'eu-dora-roi-xbrl-csv-validator-mcp');

  const listRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(listRes.result.tools.length, 2);

  const callRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'dora-roi-fk-integrity-audit',
      arguments: {
        tables: {
          'b_02.01.csv': 'c0010\nCTR-1\n',
          'b_02.02.csv': 'c0010,c0030\nCTR-999,PRV-1\n',
          'b_05.01.csv': 'c0010\nPRV-1\n',
        },
      },
    },
  });
  const parsed = JSON.parse(callRes.result.content[0].text);
  assert.equal(parsed.verdict, 'REJECTED_BY_EBA_RULES');
  assert.ok(parsed.ebaErrorCodesTriggered.includes('805'));
});
