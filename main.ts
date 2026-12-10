// Token Launch Radar — entrypoint (Node 22, standard library only).
//
// Pipeline: sealed DefiLlama snapshot in, ranked board + static dashboard + judge
// dossier out. The model lives in lib/model.ts (radar-2: TVL base, 7-day growth,
// age-with-no-token maturity, multi-chain bonus). The dashboard in dashboard/ is a
// plain static page that reads data.js written beside it; nothing here or there
// touches the network.
//
// Grader contract: reads /input/snapshot.json, writes /output (board.json, data.js,
// dashboard/, screenshots/, dossier.json), runs twice, bytes must match.
// Local run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

// Where this file lives, so dashboard/ and screenshots/ are found relative to it.
const ROOT = fileURLToPath(new URL('.', import.meta.url));

// Gate caps, from the competition's reference/gate.json.
const DOSSIER_TEXT_CAP = 65_536;
const SHOT_LIMIT = { max: 4, max_bytes: 524_288 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function die(message: string, code = 1): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** Read a --flag value (either `--flag value` or `--flag=value`), else the fallback. */
function flag(name: string, fallback: string): string {
  const args = process.argv;
  const spot = args.indexOf(`--${name}`);
  if (spot >= 0 && spot + 1 < args.length) return args[spot + 1]!;
  const glued = args.find((a) => a.startsWith(`--${name}=`));
  return glued === undefined ? fallback : glued.slice(name.length + 3);
}

// --- inputs -----------------------------------------------------------------

const inputGiven = flag('input', '/input');
const snapshotPath = inputGiven.endsWith('.json') ? inputGiven : join(inputGiven, 'snapshot.json');
if (!existsSync(snapshotPath)) {
  die(`no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);
}
const outputDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const problem = boardIssue(board, snapshot);
if (problem !== null) die(`the model wrote a board the gate refuses: ${problem}`);

// --- outputs ----------------------------------------------------------------

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outputDir, 'data.js'), dataScript(radar));

/** Copy a directory's plain files into `dest`, skipping dotfiles; returns the names copied. */
function copyDir(from: string, dest: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(dest, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    if (!statSync(src).isFile()) continue;
    copyFileSync(src, join(dest, name));
    names.push(name);
  }
  return names;
}

const dashFiles = copyDir(join(ROOT, 'dashboard'), join(outputDir, 'dashboard'));
const shotFiles = copyDir(join(ROOT, 'screenshots'), join(outputDir, 'screenshots'));
if (shotFiles.length < 3) {
  die(`screenshots/ holds ${shotFiles.length} image${shotFiles.length === 1 ? '' : 's'}: hand in 3 — the board, a detail view and a filtered view`);
}
for (const name of shotFiles) {
  if (!SHOT_NAME.test(name)) die(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
}

// Dossier last: the scorer rebuilds it from this output and compares bytes.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: DOSSIER_TEXT_CAP,
    screenshots: SHOT_LIMIT,
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(outputDir, 'board.json')}, ${join(outputDir, 'data.js')}, ${join(outputDir, 'dashboard')} (${dashFiles.length} files), ${join(outputDir, 'screenshots')} (${shotFiles.length} images) and ${join(outputDir, 'dossier.json')}\n`,
);
