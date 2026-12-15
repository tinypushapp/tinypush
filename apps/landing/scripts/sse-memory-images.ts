// Renders the graphics for /blog/sse-memory-per-connection into public/blog/.
// Data comes from the load tests described in the post.
// Run: npx tsx scripts/sse-memory-images.ts (from apps/landing)
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const OUT = "public/blog";
const ORANGE = "#ff6700";
const INK = "#1c1c1e";
const MUTED = "#8a8a8e";
const LINE = "#d9d9dc";
const BG = "#f6f6f5";
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Geist Mono', 'DejaVu Sans Mono', monospace";

const grid = (w: number, h: number, step = 28) => `
  <defs>
    <pattern id="grid" width="${step}" height="${step}" patternUnits="userSpaceOnUse">
      <path d="M ${step} 0 L 0 0 0 ${step}" fill="none" stroke="#000" stroke-opacity="0.05"/>
    </pattern>
  </defs>
  <rect width="${w}" height="${h}" fill="${BG}"/>
  <rect width="${w}" height="${h}" fill="url(#grid)"/>`;

/** Cover: a memory gauge filling with connection blocks, against a 1 GB cap. */
function cover() {
	const W = 1344;
	const H = 756;
	const cols = 24;
	const rows = 14;
	const cell = 22;
	const gap = 6;
	const gx = 150;
	const gy = 150;
	const filledRows = 12; // fills from the bottom; the newest two rows are hot
	let blocks = "";
	for (let i = 0; i < cols * rows; i++) {
		const c = i % cols;
		const fromBottom = Math.floor(i / cols);
		const x = gx + c * (cell + gap);
		const y = gy + (rows - 1 - fromBottom) * (cell + gap);
		const on = fromBottom < filledRows;
		const hot = on && fromBottom >= filledRows - 2;
		blocks += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${hot ? ORANGE : on ? "#bfbfc3" : "#fff"}" stroke="${on ? "none" : LINE}" ${hot ? 'fill-opacity="0.9"' : ""}/>`;
	}
	const gw = cols * (cell + gap) - gap;
	const gh = rows * (cell + gap) - gap;
	const capY = gy - 26;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  ${grid(W, H)}
  <rect x="${gx - 28}" y="${gy - 60}" width="${gw + 56}" height="${gh + 120}" rx="22" fill="#fff" stroke="${LINE}"/>
  <line x1="${gx - 10}" x2="${gx + gw + 10}" y1="${capY}" y2="${capY}" stroke="${ORANGE}" stroke-width="3" stroke-dasharray="10 8"/>
  <text x="${gx + gw + 10}" y="${capY - 12}" text-anchor="end" font-family="${MONO}" font-size="20" fill="${ORANGE}">1 GB</text>
  <text x="${gx - 10}" y="${capY - 12}" font-family="${MONO}" font-size="20" fill="${MUTED}">RSS</text>
  ${blocks}
  <text x="${gx}" y="${gy + gh + 44}" font-family="${MONO}" font-size="18" fill="${MUTED}">1 block ≈ 170 idle connections</text>
  <g font-family="${FONT}" fill="${INK}">
    <text x="880" y="300" font-size="26" fill="${MUTED}" font-family="${MONO}">memory per idle connection</text>
    <text x="874" y="400" font-size="120" font-weight="700" letter-spacing="-4">~16 KB</text>
    <text x="880" y="462" font-size="26" fill="${MUTED}" font-family="${MONO}">57,000 of them fill 1 GB</text>
  </g>
</svg>`;
}

const node: [number, number][] = [
	[0, 60],
	[20_000, 330],
	[40_000, 600],
];
const rust: [number, number][] = [
	[0, 10],
	[20_000, 330],
	[40_000, 655],
	[57_000, 1000],
];

/** Memory vs connections, with the 1 GB cap and the realistic production budget. */
function memoryChart() {
	const W = 1200;
	const H = 640;
	const L = 110;
	const R = 60;
	const T = 90;
	const B = 90;
	const pw = W - L - R;
	const ph = H - T - B;
	const x = (c: number) => L + (c / 60_000) * pw;
	const y = (mb: number) => T + ph - (mb / 1100) * ph;
	const path = (pts: [number, number][]) =>
		pts.map(([c, m], i) => `${i ? "L" : "M"} ${x(c)} ${y(m)}`).join(" ");
	const dots = (pts: [number, number][], color: string) =>
		pts
			.slice(1)
			.map(
				([c, m]) =>
					`<circle cx="${x(c)}" cy="${y(m)}" r="7" fill="#fff" stroke="${color}" stroke-width="3"/>`,
			)
			.join("");
	let axes = "";
	for (let c = 0; c <= 60_000; c += 10_000)
		axes += `<line x1="${x(c)}" x2="${x(c)}" y1="${T}" y2="${T + ph}" stroke="${LINE}"/><text x="${x(c)}" y="${T + ph + 34}" text-anchor="middle">${c / 1000}k</text>`;
	for (let m = 0; m <= 1000; m += 250)
		axes += `<line x1="${L}" x2="${L + pw}" y1="${y(m)}" y2="${y(m)}" stroke="${LINE}"/><text x="${L - 16}" y="${y(m) + 6}" text-anchor="end">${m === 1000 ? "1 GB" : `${m} MB`}</text>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" rx="20" fill="#fff"/>
  <text x="${L}" y="52" font-family="${FONT}" font-size="26" font-weight="600" fill="${INK}">Memory grows in a straight line with idle connections</text>
  <rect x="${x(15_000)}" y="${T}" width="${x(20_000) - x(15_000)}" height="${ph}" fill="${ORANGE}" fill-opacity="0.08"/>
  <text x="${(x(15_000) + x(20_000)) / 2}" y="${T + ph - 14}" text-anchor="middle" font-family="${MONO}" font-size="15" fill="${ORANGE}">t4g.micro budget</text>
  <g font-family="${MONO}" font-size="16" fill="${MUTED}">${axes}</g>
  <line x1="${L}" x2="${L + pw}" y1="${y(1000)}" y2="${y(1000)}" stroke="${ORANGE}" stroke-width="2.5" stroke-dasharray="8 7"/>
  <path d="${path(node)}" fill="none" stroke="${MUTED}" stroke-width="4" stroke-linejoin="round"/>
  <path d="${path(rust)}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  ${dots(node, MUTED)}${dots(rust, INK)}
  <g transform="translate(${x(57_000)} ${y(1000)})">
    <circle r="11" fill="${ORANGE}"/>
    <text x="-20" y="-18" text-anchor="end" font-family="${FONT}" font-size="18" font-weight="600" fill="${ORANGE}">out of memory at ~57k</text>
  </g>
  <g font-family="${FONT}" font-size="18" fill="${INK}" transform="translate(${x(40_000)} ${y(330)})">
    <rect x="0" y="-26" width="270" height="92" rx="10" fill="#fff" stroke="${LINE}"/>
    <line x1="18" x2="54" y1="0" y2="0" stroke="${INK}" stroke-width="4"/>
    <text x="66" y="6">Rust (axum), 1 GB cap</text>
    <line x1="18" x2="54" y1="36" y2="36" stroke="${MUTED}" stroke-width="4"/>
    <text x="66" y="42">Node.js (Express)</text>
  </g>
  <text x="${L + pw}" y="${H - 22}" text-anchor="end" font-family="${MONO}" font-size="16" fill="${MUTED}">open connections →</text>
</svg>`;
}

/** CPU seconds to open and hold 40,000 connections. */
function cpuChart() {
	const W = 1200;
	const H = 360;
	const L = 250;
	const max = 30;
	const bw = (s: number) => (s / max) * 820;
	const bar = (yy: number, label: string, s: number, color: string) => `
    <text x="${L - 24}" y="${yy + 36}" text-anchor="end" font-family="${FONT}" font-size="22" fill="${INK}">${label}</text>
    <rect x="${L}" y="${yy}" width="${bw(s)}" height="56" rx="10" fill="${color}"/>
    <text x="${L + bw(s) + 16}" y="${yy + 37}" font-family="${MONO}" font-size="22" font-weight="600" fill="${INK}">${s} s</text>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" rx="20" fill="#fff"/>
  <text x="60" y="64" font-family="${FONT}" font-size="26" font-weight="600" fill="${INK}">CPU time to open and hold 40,000 connections</text>
  ${bar(120, "Node.js (Express)", 29, "#bfbfc3")}
  ${bar(210, "Rust (axum)", 4.9, ORANGE)}
  <text x="60" y="${H - 30}" font-family="${MONO}" font-size="16" fill="${MUTED}">Memory was about the same. CPU was about 6× lower in Rust.</text>
</svg>`;
}

/** How an event reaches open streams: worker → Postgres NOTIFY → API processes → browsers. */
function architecture() {
	const W = 1200;
	const H = 460;
	const box = (
		x: number,
		y: number,
		w: number,
		h: number,
		title: string,
		sub: string,
		accent = false,
	) => `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#fff" stroke="${accent ? ORANGE : LINE}" stroke-width="${accent ? 2.5 : 1.5}"/>
    <text x="${x + w / 2}" y="${y + h / 2 - 4}" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="600" fill="${INK}">${title}</text>
    <text x="${x + w / 2}" y="${y + h / 2 + 22}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${MUTED}">${sub}</text>`;
	const arrow = (
		x1: number,
		y1: number,
		x2: number,
		y2: number,
		dashed = false,
	) =>
		`<path d="M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}" fill="none" stroke="${ORANGE}" stroke-width="2.5" ${dashed ? 'stroke-dasharray="6 6"' : ""} marker-end="url(#arrow)"/>`;
	const tabs = (x: number, y: number, n: number) =>
		Array.from(
			{ length: n },
			(_, i) =>
				`<rect x="${x + i * 34}" y="${y}" width="26" height="20" rx="4" fill="${BG}" stroke="${LINE}"/>`,
		).join("");
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="${ORANGE}"/></marker>
  </defs>
  <rect width="${W}" height="${H}" rx="20" fill="#fff"/>
  ${box(50, 180, 200, 100, "Worker", "stores notification")}
  ${box(330, 180, 220, 100, "Postgres", "NOTIFY (ids only)", true)}
  ${box(640, 70, 230, 100, "API process A", "Map&lt;user, Set&lt;stream&gt;&gt;")}
  ${box(640, 290, 230, 100, "API process B", "Map&lt;user, Set&lt;stream&gt;&gt;")}
  ${arrow(250, 230, 328, 230)}
  ${arrow(550, 230, 638, 120)}
  ${arrow(550, 230, 638, 340)}
  ${arrow(870, 120, 950, 120)}
  ${arrow(870, 340, 950, 340)}
  <g>${tabs(960, 98, 6)}<text x="960" y="150" font-family="${MONO}" font-size="14" fill="${MUTED}">~16 KB each, held open</text></g>
  <g>${tabs(960, 318, 6)}<text x="960" y="370" font-family="${MONO}" font-size="14" fill="${MUTED}">~16 KB each, held open</text></g>
  <text x="50" y="60" font-family="${FONT}" font-size="26" font-weight="600" fill="${INK}">Every process holds its own streams</text>
</svg>`;
}

const files: [string, string][] = [
	["sse-memory-chart.svg", memoryChart()],
	["sse-cpu-chart.svg", cpuChart()],
	["sse-architecture.svg", architecture()],
];
for (const [name, svg] of files) writeFileSync(`${OUT}/${name}`, svg);

await sharp(Buffer.from(cover()))
	.jpeg({ quality: 88 })
	.toFile(`${OUT}/sse-memory-per-connection.jpg`);
console.log(
	"wrote",
	[...files.map((f) => f[0]), "sse-memory-per-connection.jpg"].join(", "),
);
