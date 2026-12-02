#!/usr/bin/env node
// Builds styles/epure.min.css (Tailwind CSS v4, no CDN, output is committed).
//   pnpm build   regenerate the icon sheet and compile the stylesheet
//   pnpm check   rebuild into a temp file and fail if the committed CSS is stale
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconCss } from './icons.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const check = process.argv.includes('--check');

function tailwindBin() {
	const pkgPath = require.resolve('@tailwindcss/cli/package.json');
	const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
	const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin.tailwindcss;
	return join(dirname(pkgPath), bin);
}

function compile(input, output) {
	execFileSync(process.execPath, [tailwindBin(), '-i', input, '-o', output, '--minify'], {
		cwd: ROOT,
		stdio: ['ignore', 'inherit', 'inherit'],
	});
}

writeFileSync(join(ROOT, 'src/_icons.css'), iconCss());

const targets = [
	['src/epure.css', 'styles/epure.min.css'],
	['src/embed.css', 'styles/embed.min.css'],
];

if (!check) {
	for (const [src, out] of targets) {
		compile(src, out);
		console.log(`built ${out} (${(readFileSync(join(ROOT, out)).length / 1024).toFixed(1)} KiB)`);
	}
	const css = readFileSync(join(ROOT, 'styles/epure.min.css'), 'utf8');
	if (/@accent|@theme/.test(css)) throw new Error('unprocessed Tailwind directives left in output');
} else {
	const tmp = mkdtempSync(join(tmpdir(), 'epure-'));
	let stale = false;
	try {
		for (const [src, out] of targets) {
			const probe = join(tmp, out.replace(/\//g, '_'));
			compile(src, probe);
			const fresh = readFileSync(probe, 'utf8');
			const committed = existsSync(join(ROOT, out)) ? readFileSync(join(ROOT, out), 'utf8') : '';
			if (fresh !== committed) { console.error(`${out} is out of date, run: pnpm build`); stale = true; }
		}
	} finally { rmSync(tmp, { recursive: true, force: true }); }
	if (stale) process.exit(1);
	console.log('styles are up to date');
}
