import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {createApp, openStore} from './baseline-build/venues/doltone-hyde-park/server/server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pilot = path.join(here, 'baseline-build/venues/doltone-hyde-park');
const db = openStore(':memory:');
const server = createServer(createApp({db, mediaDir: path.join(here, 'synthetic-media')}));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
console.log('Isolated evaluator server', url);
const scenario = process.argv[2] ?? 'screens';
const jobs = {
  screens: [path.join(pilot, 'tools/benchmark.mjs'), '--label', 'frozen', '--base', url, '--only', '01-arrival-full-interface,02-long-axis,04-bridal-table-florals,05-table-setting-closeup,06-chandelier-closeup,08-evening-dinner,12-mobile-arrival'],
  exercise: [path.join(here, 'exercise.mjs'), url],
  discrete: [path.join(here, 'exercise.mjs'), url, '--discrete'],
  aisle: [path.join(here,'baseline-aisle.mjs'),url,process.argv[3]??'integrated'],
  mobile: [path.join(here,'baseline-aisle.mjs'),url,'integrated','touch']
};
if (!jobs[scenario]) throw new Error('Unknown capture scenario');
mkdirSync(path.join(here, 'observations'), {recursive: true});
const job = spawn(process.execPath, jobs[scenario], {stdio:'inherit', env: {...process.env, PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH || 'C:/Users/emadh/AppData/Local/ms-playwright'}});
try { const [code] = await once(job, 'exit'); process.exitCode = code ?? 1; }
finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); db.close(); }
