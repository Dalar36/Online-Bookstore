// Execute a SQL file against the LOCAL D1 database.
//
// Wrangler 4.50.0 under Node 26 fails `d1 execute --file` with
// ERR_INVALID_STATE ("A FileHandle object was closed during garbage
// collection") after the statements have already been applied, so the command
// exits 1 even on success. Passing the same SQL text through `--command`
// avoids the broken file-handle path. Nothing is sent to a remote database.
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/d1-exec.mjs <sql-file> [extra wrangler args]');
  process.exit(2);
}

const sql = await readFile(resolve(file), 'utf8');
const wrangler = resolve('node_modules/wrangler/bin/wrangler.js');
// Use the `--command=<sql>` form as one argument: a SQL file that starts with
// a `--` comment would otherwise be parsed as an unknown CLI flag by yargs.
const child = spawn(
  process.execPath,
  [wrangler, 'd1', 'execute', 'DB', '--local', `--command=${sql}`, ...process.argv.slice(3)],
  {stdio: 'inherit'}
);

child.once('error', error => {
  console.error(error);
  process.exit(1);
});
child.once('exit', code => {
  process.exit(code ?? 1);
});
