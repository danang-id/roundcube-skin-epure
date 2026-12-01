#!/usr/bin/env node
// Build the Épuré skin against a Roundcube release (it extends Elastic, so Elastic's LESS is the base).
//
//   npm run build                          # downloads Roundcube 1.7.1 into .cache/ the first time
//   npm run build -- --roundcube /path/to/roundcubemail-1.7.x
//   npm run build -- --version 1.7.2
//   npm run check                          # build twice with two different accents and fail on any accent leak
//
// The accent: src/_variables.less defines one sentinel colour (@accent). The skin is compiled twice with two different
// accents; every colour that differs between the two builds is rewritten into CSS that reads var(--epure-accent).
// Differences that cannot be expressed from the accent are reported as leaks (npm run check fails on them).

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import less from 'less';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SENTINEL = '#2563eb';
const PROBE = '#e11d48';
const VAR = 'var(--epure-accent)';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const CHECK = args.includes('--check');
const VERSION = opt('--version', '1.7.1');

// ---------- locate Roundcube ----------
function roundcubeDir() {
	const given = opt('--roundcube', process.env.ROUNDCUBE_DIR);
	if (given) return resolve(given);
	const cache = join(ROOT, '.cache');
	const dir = join(cache, `roundcubemail-${VERSION}`);
	if (existsSync(join(dir, 'skins/elastic'))) return dir;
	mkdirSync(cache, { recursive: true });
	const url = `https://github.com/roundcube/roundcubemail/releases/download/${VERSION}/roundcubemail-${VERSION}-complete.tar.gz`;
	console.log(`downloading ${url}`);
	execFileSync('curl', ['-fsSL', '-o', join(cache, 'rc.tgz'), url], { stdio: 'inherit' });
	execFileSync('tar', ['xzf', join(cache, 'rc.tgz'), '-C', cache], { stdio: 'inherit' });
	return dir;
}

// ---------- colour helpers ----------
const norm = (h) => {
	h = h.toLowerCase();
	if (/^#[0-9a-f]{3}$/.test(h)) h = '#' + [...h.slice(1)].map((c) => c + c).join('');
	return h;
};
const shorten = (h) => (/^#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3$/.test(h) ? '#' + h[1] + h[3] + h[5] : null);
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Ask LESS itself for darken/lighten/tint/shade of an accent (exact rounding): hex -> candidate keys ("darken:20").
// Elastic's dark mode also nests them (lighten(shade(accent, 60%), 5%)), so two-step keys ("shade:60>lighten:5") are probed too.
const FNS = ['darken', 'lighten', 'tint', 'shade'];
async function accentTable(accent) {
	let src = '';
	const probes = [];
	const add = (key, call) => { probes.push(key); src += `.p${probes.length - 1}{c:${call}}\n`; };
	for (const fn of FNS) for (let n = 1; n <= 99; n++) add(`${fn}:${n}`, `${fn}(${accent}, ${n}%)`);
	for (const f1 of FNS) for (let n1 = 1; n1 <= 99; n1++)
		for (const f2 of FNS) for (let n2 = 1; n2 <= 20; n2++) add(`${f1}:${n1}>${f2}:${n2}`, `${f2}(${f1}(${accent}, ${n1}%), ${n2}%)`);
	const css = (await less.render(src, { compress: true })).css;
	const table = new Map([[norm(accent), ['var']]]);
	for (const m of css.matchAll(/\.p(\d+)\{c:([^}]+)\}/g)) {
		const hex = norm(m[2]);
		if (!/^#[0-9a-f]{6}$/.test(hex)) continue;
		if (!table.has(hex)) table.set(hex, []);
		table.get(hex).push(probes[+m[1]]);
	}
	return table;
}

const exprOf = (key) => key === 'var' ? VAR : key.split('>').reduce((base, step) => {
	const [fn, n] = step.split(':');
	return {
		darken: `hsl(from ${base} h s calc(l - ${n}))`,
		lighten: `hsl(from ${base} h s calc(l + ${n}))`,
		tint: `color-mix(in srgb,#fff ${n}%,${base})`,
		shade: `color-mix(in srgb,#000 ${n}%,${base})`,
	}[fn];
}, VAR);

const COLOR = /#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z_-])|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*(?:,\s*[0-9.]+\s*)?\)/g;
const parseColor = (tok) => {
	if (tok[0] === '#') { const h = norm(tok); return h.length === 7 ? { hex: h, a: 1 } : null; }
	const m = tok.match(/\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?/);
	const hex = '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('');
	return { hex, a: m[4] === undefined ? 1 : parseFloat(m[4]) };
};

// Compile with two different accents. A colour that differs between the two outputs depends on the accent:
// find which accent expression explains BOTH values and swap it for CSS that reads var(--epure-accent).
// A difference no expression explains is a leak (baked-in accent) and is reported.
function rewriteAccent(cssA, cssB, tableA, tableB) {
	const ta = [...cssA.matchAll(COLOR)], tb = [...cssB.matchAll(COLOR)];
	const leaks = [];
	if (ta.length !== tb.length) return { css: cssA, leaks: ['structure differs between the two builds'] };
	let out = '', last = 0;
	ta.forEach((m, i) => {
		out += cssA.slice(last, m.index);
		last = m.index + m[0].length;
		if (m[0] === tb[i][0]) { out += m[0]; return; }
		const ca = parseColor(m[0]), cb = parseColor(tb[i][0]);
		let key = null;
		if (ca && cb && ca.a === cb.a) {
			const common = (tableA.get(ca.hex) || []).filter((k) => (tableB.get(cb.hex) || []).includes(k));
			key = common[0] || null;
		}
		if (!key) { leaks.push(`${m[0]}  vs  ${tb[i][0]}   near: ${cssA.slice(Math.max(0, m.index - 70), m.index).replace(/\s+/g, ' ')}`); out += m[0]; return; }
		const expr = exprOf(key);
		out += ca.a === 1 ? expr : `color-mix(in srgb,${expr} ${+(ca.a * 100).toFixed(1)}%,transparent)`;
	});
	out += cssA.slice(last);
	return { css: out, leaks };
}

// ---------- compile ----------
function compile(rc, accent, entries) {
	const work = mkdtempSync(join(tmpdir(), 'epure-'));
	try {
		cpSync(join(rc, 'skins/elastic'), join(work, 'elastic'), { recursive: true });
		const vars = readFileSync(join(ROOT, 'src/_variables.less'), 'utf8').replace(/^@accent:\s*#[0-9a-fA-F]{3,6};/m, `@accent: ${accent};`);
		writeFileSync(join(work, 'elastic/styles/_variables.less'), vars);
		cpSync(join(ROOT, 'src/_styles.less'), join(work, 'elastic/styles/_styles.less'));
		const lessc = join(ROOT, 'node_modules/.bin/lessc');
		const out = {};
		for (const f of entries) {
			out[f] = execFileSync(lessc, ['--clean-css=--s1 --advanced', join(work, `elastic/styles/${f}.less`)], { encoding: 'utf8', maxBuffer: 1 << 26 });
			// the skin lives next to elastic: point font and image urls at the parent skin
			out[f] = out[f].replace(/url\((['"]?)\.\.\/(fonts|images)\//g, 'url($1../../elastic/$2/');
		}
		return out;
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}

const diffCss = (a, b) => {
	const x = a.split(/([{};])/), y = b.split(/([{};])/), out = [];
	for (let i = 0; i < Math.max(x.length, y.length) && out.length < 12; i++) {
		if (x[i] !== y[i]) out.push(`  ...${(x[i - 2] || '').slice(-60)}${x[i - 1] || ''}\n    A: ${x[i]}\n    B: ${y[i]}`);
	}
	return out;
};

// ---------- main ----------
const rc = roundcubeDir();
if (!existsSync(join(rc, 'skins/elastic/styles/styles.less'))) { console.error(`not a Roundcube tree: ${rc}`); process.exit(1); }
console.log(`Roundcube: ${rc}`);

const [tableA, tableB] = [await accentTable(SENTINEL), await accentTable(PROBE)];
const a = compile(rc, SENTINEL, ['styles', 'embed', 'print']);
const b = compile(rc, PROBE, ['styles']);
const { css: styles, leaks } = rewriteAccent(a.styles, b.styles, tableA, tableB);
if (leaks.length) {
	console.error(`ACCENT LEAK: ${leaks.length} colour(s) depend on the accent but cannot be expressed from it:`);
	console.error([...new Set(leaks)].slice(0, 25).map((l) => '  ' + l).join('\n'));
	if (CHECK) process.exit(1);
	console.error('(continuing: fix these in src/ before releasing)');
} else {
	console.log('accent check passed: nothing derived from the accent is baked in');
}
if (CHECK) process.exit(0);

mkdirSync(join(ROOT, 'styles'), { recursive: true });
writeFileSync(join(ROOT, 'styles/styles.min.css'), styles);
// embed.css (message body iframe) and print.css cannot see the page's custom properties: keep them baked.
writeFileSync(join(ROOT, 'styles/embed.min.css'), a.embed);
writeFileSync(join(ROOT, 'styles/print.min.css'), a.print);

// layout.html: Elastic's own, plus the accent from config, injected before </head> (stays in sync with Elastic)
const layout = readFileSync(join(rc, 'skins/elastic/templates/includes/layout.html'), 'utf8');
if (!layout.includes('</head>')) { console.error('layout.html has no </head>'); process.exit(1); }
const inject = `\t<roundcube:if condition="config:epure_accent" />\n\t\t<style>:root{--epure-accent:<roundcube:exp expression="config:epure_accent" />}</style>\n\t<roundcube:endif />\n`;
mkdirSync(join(ROOT, 'templates/includes'), { recursive: true });
writeFileSync(join(ROOT, 'templates/includes/layout.html'), layout.replace('</head>', inject + '</head>'));

// Elastic's login and menu templates point at /images/logo.svg, which resolves inside the skin that owns the
// template (Elastic). Re-emit them so the logo comes from this skin; the rail uses the small mark.
const copyTemplate = (rel, transform) => {
	const src = readFileSync(join(rc, 'skins/elastic/templates', rel), 'utf8');
	const out = transform(src);
	if (!out.includes('/images/logo')) { console.error(`${rel}: no logo reference found, Elastic changed?`); process.exit(1); }
	mkdirSync(dirname(join(ROOT, 'templates', rel)), { recursive: true });
	writeFileSync(join(ROOT, 'templates', rel), out);
};
copyTemplate('login.html', (t) => t);
copyTemplate('includes/menu.html', (t) => t.replace('src="/images/logo.svg"', 'src="/images/logo-small.svg"'));

console.log(`built ${['styles', 'embed', 'print'].map((f) => f + '.min.css').join(', ')} + templates/includes/layout.html`);
