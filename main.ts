// main.ts — hands the HomeBudget site in to make.fun.
// Node, standard library only, no network, deterministic: it copies
// the static site in app/ and the screenshots in screenshots/ from
// beside this file into the output directory, then writes
// dossier.json there using the vendored make.fun library. The
// library file vendor/makefun-frontend.ts is the kit's copy, kept
// byte for byte unchanged, because the scorer rebuilds the dossier
// with its own copy and compares the two.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader's container MAKEFUN_OUTPUT_DIR is unset and the
// output directory is /output.
//
// Note: this program only ever copies files and creates the output
// directory. It never changes permissions on the output directory
// itself — the grader runs as a different user on a directory it
// does not own, so a chmod there would fail the whole run.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

// The folder this file lives in — app/ and screenshots/ sit beside it.
const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, mirrored here so a too-large entry is
// refused at build time instead of at the gate: at most 160 KiB of
// dossier text, at most 4 screenshots of at most 256 KiB each, at
// most 993 files and directories in app/ and 16 MiB of app files.
const dossierLimits = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
};

// Copy one folder tree into the output directory, creating the
// destination first so a missing folder is never an error.
function copyTree(source, target) {
  mkdirSync(target, { recursive: true });
  cpSync(source, target, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
// Re-running is safe: cpSync overwrites files already in out/,
// so a stale dossier or screenshot from an earlier run never lingers.
copyTree(join(rootDir, 'app'), join(outputDir, 'app'));
if (existsSync(join(rootDir, 'screenshots'))) {
  copyTree(join(rootDir, 'screenshots'), join(outputDir, 'screenshots'));
}

writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, dossierLimits));
console.log('HomeBudget entry written to ' + outputDir);
