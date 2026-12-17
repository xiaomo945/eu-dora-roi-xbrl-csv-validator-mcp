import fs from 'node:fs';
import path from 'node:path';
import { createMcpHttpServer, startMcpStdioServer } from './mcpServer.mjs';
import { createPpeBilling, resolveApifySdk } from './ppeBilling.mjs';
import { executeDoraValidation } from './doraValidator.mjs';

export async function runDoraActor({ input, storageDir = path.resolve('storage'), actorSdk = undefined } = {}) {
  const sdk = await resolveApifySdk(actorSdk);
  if (sdk && typeof sdk.init === 'function') {
    await sdk.init();
  }

  const ppe = createPpeBilling({ actorSdk: sdk });
  await ppe.charge('actor-start', 1);

  if (process.argv.includes('--mcp-stdio')) {
    startMcpStdioServer({ ppeBilling: ppe });
    return { mcpStdioActive: true };
  }

  if (process.env.APIFY_META_ORIGIN === 'STANDBY') {
    const port = Number(process.env.ACTOR_STANDBY_PORT || process.env.APIFY_ACTOR_STANDBY_PORT || 8080);
    const server = createMcpHttpServer({ ppeBilling: ppe });
    await new Promise((resolve) => server.listen(port, resolve));
    return { mcpStandbyPort: port };
  }

  let payload = input;
  if (!payload && sdk && typeof sdk.getInput === 'function') {
    payload = await sdk.getInput();
  }
  if (!payload) {
    const cliArg = process.argv[2];
    if (cliArg && cliArg.trim().startsWith('{')) {
      payload = JSON.parse(cliArg);
    } else {
      const inputPath = path.join(storageDir, 'key_value_stores', 'default', 'INPUT.json');
      payload = fs.existsSync(inputPath)
        ? JSON.parse(fs.readFileSync(inputPath, 'utf8'))
        : {
            mode: 'batch_all',
            reportsJson: {
              documentInfo: {
                documentType: 'https://xbrl.org/2021/xbrl-csv',
                extends: ['https://www.eba.europa.eu/eu/fr/xbrl/crr/fws/dora/4.0/mod/dora.json'],
              },
            },
            parametersCsv: 'name,value\nentityID,rs:549300DEMO1234567890.CON\nrefPeriod,2026-12-31\nbaseCurrency,EUR\n',
            filingIndicatorsCsv: 'templateID,reported\nb_01.01,true\nb_01.02,true\nb_02.01,true\nb_05.01,true\n',
            tables: {
              'b_01.02.csv': 'c0010,c0020\nENT-01,LEI-549300DEMO1234567890\n',
              'b_02.01.csv': 'c0010,c0020\nCTR-100,CLOUD-OPS\n',
              'b_02.02.csv': 'c0010,c0020,c0030\nCTR-100,ENT-01,PRV-01\n',
              'b_05.01.csv': 'c0010,c0020\nPRV-01,Vendor Alpha GmbH\n',
            },
          };
    }
  }

  const mode = payload.mode || 'batch_all';
  const results = [];
  if (!ppe.isLimitReached()) {
    results.push(await executeDoraValidation(payload, { mode, ppeBilling: ppe }));
  }

  const ppeSummary = ppe.getSummary();

  if (sdk && typeof sdk.pushData === 'function') {
    if (results.length > 0) await sdk.pushData(results);
    if (typeof sdk.setValue === 'function') await sdk.setValue('PPE_SUMMARY', ppeSummary);
    if (typeof sdk.exit === 'function') await sdk.exit();
  }

  const datasetDir = path.join(storageDir, 'datasets', 'default');
  const kvsDir = path.join(storageDir, 'key_value_stores', 'default');
  fs.mkdirSync(datasetDir, { recursive: true });
  fs.mkdirSync(kvsDir, { recursive: true });
  results.forEach((row, idx) => {
    fs.writeFileSync(path.join(datasetDir, `${String(idx + 1).padStart(9, '0')}.json`), JSON.stringify(row, null, 2), 'utf8');
  });
  fs.writeFileSync(path.join(kvsDir, 'PPE_SUMMARY.json'), JSON.stringify(ppeSummary, null, 2), 'utf8');

  return { results, ppeSummary };
}

const isEntry =
  process.argv[1] &&
  (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('main.mjs'));

if (isEntry) {
  const out = await runDoraActor();
  if (out?.results) {
    console.log(JSON.stringify(out, null, 2));
  }
}
