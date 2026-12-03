// Token Launch Radar — entrypoint (Node 22, standard library only).
//
// Reads the sealed DefiLlama snapshot (the grader mounts it at /input;
// locally pass --input <file|dir>), builds the ranked board with the model
// in lib/model.ts, and writes everything the gate reads into the output
// directory (/output in the grader; MAKEFUN_OUTPUT_DIR or --output locally):
//
//   board.json    the ranked board, one row per pre-token candidate
//   data.js       the same radar as a script the dashboard loads
//   dashboard/    this repository's static page, copied across
//   screenshots/  this repository's three screenshots, copied across
//   dossier.json  buildDossier's summary of the two above, written last
//
// Two runs on the same snapshot write the same bytes: the model reads no
// clock and no randomness, and every sort ends in a slug tie-break.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const DOSSIER_TEXT_MAX = 65_536;

/** Value of `--name value` or `--name=value` in argv, else the fallback. */
function option(name: string, fallback: string): string {
  const args = process.argv.slice(2);
  const at = args.indexOf(`--${name}`);
  if (at !== -1 && args[at + 1] !== undefined) return args[at + 1]!;
  const glued = args.find((a) => a.startsWith(`--${name}=`));
  return glued === undefined ? fallback : glued.slice(name.length + 3);
}

function fail(message: string): never {
  process.stderr.write(`token-radar: ${message}\n`);
  process.exit(1);
}

const inputArg = option('input', '/input');
const inputPath = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputPath)) {
  fail(`no snapshot at ${inputPath} — pass --input <snapshot.json|directory> or mount the sealed snapshot at /input`);
}
const outDir = option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputPath, 'utf8'));
// The build's fingerprint: the first 8 hex of this file's own sha256.
// The dashboard prints it on the integrity strip beside the totals it
// recomputes in the browser; it is stable across runs of the same commit.
const checksumMainTs = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex').slice(0, 8);
const radar = buildRadar(snapshot, checksumMainTs);
const issue = boardIssue(radar.rows, snapshot);
if (issue !== null) fail(`the board fails the gate's shape: ${issue}`);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: radar.rows })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

/** Copy a directory's regular files (dotfiles skipped) into the output, recursively. */
function copyTree(from: string, to: string): number {
  if (!existsSync(from)) return 0;
  let count = 0;
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      count += copyTree(src, dst);
    } else if (statSync(src).isFile()) {
      mkdirSync(to, { recursive: true });
      copyFileSync(src, dst);
      count += 1;
    }
  }
  return count;
}

const pageFiles = copyTree(join(repoDir, 'dashboard'), join(outDir, 'dashboard'));
if (pageFiles < 3) fail(`dashboard/ holds ${pageFiles} files — the page needs at least its index.html, one stylesheet and one script`);
const shotFiles = copyTree(join(repoDir, 'screenshots'), join(outDir, 'screenshots'));
if (shotFiles < 3) fail(`screenshots/ holds ${shotFiles} files — the entry hands in three: the board, a detail view and a filtered view`);

// Written last and byte-compared by the scorer: build it from the finished output.
const dossier = buildDossier(outDir, {
  text_max_bytes: DOSSIER_TEXT_MAX,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
// The gate re-derives the dossier from the same files: rebuild it here and
// refuse to finish if the two builds differ. Compared as UTF-8 bytes —
// what the gate reads — because buildDossier's returned string can carry
// code units that encode identically.
const dossierAgain = buildDossier(outDir, {
  text_max_bytes: DOSSIER_TEXT_MAX,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
if (!Buffer.from(dossierAgain, 'utf8').equals(Buffer.from(dossier, 'utf8'))) fail('dossier rebuild differs from the dossier written — not deterministic');
const failedChecks = radar.checks.filter((c) => !c.pass);
if (failedChecks.length > 0) fail(`self-checks failed: ${failedChecks.map((c) => c.name).join(', ')}`);

process.stdout.write(
  `token-radar: ${radar.meta.protocols} protocols read, ${radar.meta.watchlist} on the watchlist, ${radar.rows.length} pre-token candidates ranked\n` +
    `token-radar: coverage ${radar.coverage.ranked} ranked + ${radar.coverage.trading} trading + ${radar.coverage.excluded} excluded = ${radar.coverage.total}; checks ${radar.meta.checks_passed}/${radar.meta.checks_total} pass; value fit ln(mcap) = ${radar.value_model.intercept.toFixed(3)} + ${radar.value_model.slope.toFixed(3)} ln(TVL), held-out miss x${Math.exp(radar.term_audit_base.loo_log).toFixed(2)} LOO / x${Math.exp(radar.term_audit_base.wf_log).toFixed(2)} WF\n` +
    `token-radar: total implied $${radar.meta.total_implied_usd.toLocaleString('en-US')}; farm tiers ${radar.farm_counts.farm} FARM / ${radar.farm_counts.marginal} MARGINAL / ${radar.farm_counts.skip} SKIP; checksum ${radar.meta.checksum_main_ts}\n` +
    `token-radar: wrote board.json (${radar.rows.length} rows), data.js, dashboard/ (${pageFiles} files), screenshots/ (${shotFiles} files), dossier.json (${dossier.length} bytes)\n`,
);
