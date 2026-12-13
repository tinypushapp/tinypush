// Renders public/use-cases/<slug>.webp from src/lib/useCases.ts.
// Run after editing use cases: npm run images:use-cases -w @tinypush/landing
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { USE_CASES, type UseCaseGroup } from "../src/lib/useCases";

const W = 800;
const H = 420;
const COLORS: Record<
	UseCaseGroup,
	{ accent: string; tint: string; label: string }
> = {
	monitoring: { accent: "#ff6700", tint: "#fff1e6", label: "ALERT" },
	business: { accent: "#2f7d4d", tint: "#e9f4ed", label: "EVENT" },
	product: { accent: "#4f6bed", tint: "#eceffd", label: "INBOX" },
};

const esc = (s: string) =>
	s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const clip = (s: string, n: number) =>
	s.length > n ? `${s.slice(0, n - 1)}…` : s;

function svg(
	group: UseCaseGroup,
	title: string,
	body: string,
	category: string,
) {
	const c = COLORS[group];
	const font = "Lato, 'DejaVu Sans', sans-serif";
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.3" fill="#000" fill-opacity="0.07"/>
    </pattern>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="160%">
      <feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#000" flood-opacity="0.12"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="${c.tint}"/>
  <rect width="${W}" height="${H}" fill="url(#dots)"/>
  <circle cx="${W - 90}" cy="70" r="150" fill="${c.accent}" fill-opacity="0.08"/>
  <circle cx="80" cy="${H - 40}" r="110" fill="${c.accent}" fill-opacity="0.06"/>

  <!-- back cards suggest an inbox stack -->
  <rect x="150" y="236" width="500" height="96" rx="18" fill="#fff" fill-opacity="0.55"/>
  <rect x="125" y="214" width="550" height="96" rx="18" fill="#fff" fill-opacity="0.8"/>

  <g filter="url(#sh)">
    <rect x="100" y="120" width="600" height="150" rx="20" fill="#fff"/>
  </g>
  <rect x="128" y="150" width="56" height="56" rx="14" fill="${c.accent}"/>
  <path transform="translate(140 160)" fill="#fff"
    d="M16 34a5 5 0 0 0 5-5h-10a5 5 0 0 0 5 5zm12-10V15a12 12 0 0 0-9-11.6V2a3 3 0 0 0-6 0v1.4A12 12 0 0 0 4 15v9l-3 3v2h30v-2z"/>
  <text x="204" y="170" font-family="${font}" font-size="25" font-weight="700" fill="#111">${esc(clip(title, 34))}</text>
  <text x="204" y="202" font-family="${font}" font-size="19" fill="#555">${esc(clip(body, 44))}</text>
  <text x="672" y="168" text-anchor="end" font-family="${font}" font-size="15" fill="#999">now</text>
  <rect x="204" y="222" width="${category.length * 9 + 26}" height="28" rx="14" fill="${c.tint}"/>
  <text x="217" y="241" font-family="${font}" font-size="14" font-weight="700" fill="${c.accent}">${esc(category)}</text>

  <text x="100" y="78" font-family="${font}" font-size="15" font-weight="700" letter-spacing="3" fill="${c.accent}">${c.label}</text>
  <circle cx="${100 + c.label.length * 13 + 14}" cy="73" r="5" fill="${c.accent}"/>
</svg>`;
}

const out = new URL("../public/use-cases/", import.meta.url);
mkdirSync(out, { recursive: true });
let total = 0;
for (const uc of USE_CASES) {
	const category =
		uc.code.code.match(/category[":\s\\]+([\w:-]+)/)?.[1] ?? uc.group;
	const buf = await sharp(
		Buffer.from(svg(uc.group, uc.toast.title, uc.toast.body, category)),
	)
		.webp({ quality: 72, effort: 6 })
		.toBuffer();
	await sharp(buf).toFile(new URL(`${uc.slug}.webp`, out).pathname);
	total += buf.length;
	console.log(`${uc.slug}.webp ${(buf.length / 1024).toFixed(1)} KB`);
}
console.log(`total ${(total / 1024).toFixed(1)} KB`);
