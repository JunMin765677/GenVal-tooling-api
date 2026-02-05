// src/ui/ui.view.ts
import type { Response } from "express";

export function escapeHtml(input: unknown): string {
  const s = String(input ?? "");
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function setUiHtmlHeaders(res: Response) {
  // UI 通常不該被長快取（避免看舊資料）
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  // 基本防護
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");

  // 目前使用 inline style + inline script：CSP 必須允許 unsafe-inline
  // 未來若把 CSS/JS 外掛（static file），可移除 unsafe-inline
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'self'",
    ].join("; ")
  );
}

// ✅ 統一淺色風格：不使用 prefers-color-scheme dark
export const BASE_CSS = `
:root{
  --bg:#f5f6f8;      /* page background (light gray) */
  --fg:#111;
  --muted:#666;
  --border:#e7e7ea;
  --card:#fff;
  --th:#fafafa;
  --ok:#137333;
  --bad:#b3261e;
  --link:#0b57d0;
  --codebg:#0b1020;
  --codefg:#e6edf3;
}

*{ box-sizing:border-box; }

body{
  font-family: ui-sans-serif, system-ui, -apple-system;
  margin: 24px;
  background: var(--bg);
  color: var(--fg);
}

a{ color: var(--link); text-decoration:none; }
a:hover{ text-decoration:underline; }

.row{ display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
.pill{
  padding:4px 10px;
  border:1px solid var(--border);
  border-radius:999px;
  background: color-mix(in srgb, var(--card) 92%, transparent);
}

.muted{ color: var(--muted); }

.card{
  border:1px solid var(--border);
  border-radius:12px;
  padding:16px;
  margin-top:16px;
  background: var(--card);
}

.btn{
  padding:8px 12px;
  border:1px solid var(--border);
  border-radius:10px;
  background: var(--card);
  cursor:pointer;
  color: var(--fg);
}
.btn:disabled{ opacity:.6; cursor:not-allowed; }

.small{ font-size:12px; }

.ok{ color: var(--ok); font-weight:600; }
.bad{ color: var(--bad); font-weight:600; }

code{
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size:12px;
}

pre{
  background: var(--codebg);
  color: var(--codefg);
  padding:12px;
  border-radius:10px;
  overflow:auto;
  max-height:55vh;
}

table{
  border-collapse:collapse;
  width:100%;
  margin-top:16px;
}
th, td{
  border:1px solid var(--border);
  padding:10px;
  text-align:left;
  vertical-align:top;
}
th{
  background: var(--th);
  position: sticky;
  top: 0;
  z-index: 1;
}
tr:nth-child(even) td{
  background: color-mix(in srgb, var(--card) 92%, transparent);
}

.tag{
  display:inline-block;
  padding:2px 8px;
  border:1px solid var(--border);
  border-radius:999px;
  margin-right:6px;
  margin-bottom:6px;
  font-size:12px;
}
`;

export function layout(opts: {
  title: string;
  body: string;
  headExtra?: string;
  script?: string;
}) {
  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(opts.title)}</title>
  <style>${BASE_CSS}</style>
  ${opts.headExtra ?? ""}
</head>
<body>
${opts.body}
${opts.script ? `<script>${opts.script}</script>` : ""}
</body>
</html>`;
}