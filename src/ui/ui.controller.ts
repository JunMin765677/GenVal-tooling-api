// src/ui/ui.controller.ts
import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { UiRunsService } from './ui-runs.service';

@Controller('ui')
export class UiController {
  constructor(private readonly uiRuns: UiRunsService) {}

  @Get()
  async index(@Query('limit') limitRaw: string | undefined, @Res() res: Response) {
    const limit = Math.min(200, Math.max(1, Number(limitRaw || 30) || 30));
    const runs = await this.uiRuns.listRecentRuns(limit);

    const html = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>GenVal Runs</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, -apple-system; margin: 24px; }
    .row { display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
    .pill { padding: 4px 10px; border: 1px solid #ddd; border-radius: 999px; }
    a { color: #0b57d0; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .muted { color: #666; }
    table { border-collapse: collapse; width: 100%; margin-top: 16px; }
    th, td { border: 1px solid #eee; padding: 10px; text-align: left; vertical-align: top; }
    th { background: #fafafa; }
    .ok { color: #137333; font-weight: 600; }
    .bad { color: #b3261e; font-weight: 600; }
    .tag { display:inline-block; padding:2px 8px; border:1px solid #e5e5e5; border-radius:999px; margin-right:6px; margin-bottom:6px; font-size:12px; }
    .status { font-weight:700; }
    .card { border:1px solid #eee; border-radius:12px; padding:16px; margin-top:16px; }
    .btn { padding: 8px 12px; border:1px solid #ddd; border-radius:10px; background:#fff; cursor:pointer; }
    .btn:disabled { opacity:.6; cursor:not-allowed; }
    .small { font-size:12px; }
    pre { background:#0b1020; color:#e6edf3; padding:12px; border-radius:10px; overflow:auto; max-height: 35vh; }
  </style>
</head>
<body>
  <div class="row">
    <div class="pill"><strong>Runs</strong> <span class="muted">(latest ${limit})</span></div>
    <div class="pill"><a href="/ui?limit=30">30</a></div>
    <div class="pill"><a href="/ui?limit=60">60</a></div>
    <div class="pill"><a href="/ui?limit=120">120</a></div>
    <div class="pill"><a href="/ui?limit=200">200</a></div>
    <div class="pill"><a href="/ui/gen" target="_blank">+ Create run</a></div>
  </div>

  <h2 style="margin-top:18px;">Recent Runs</h2>

  <div class="card">
    <div class="row" style="justify-content:space-between;">
      <h2 style="margin:0;">Validation Summary</h2>
      <button id="btnRefreshSummary" class="btn">Refresh</button>
    </div>
    <div id="summaryBox" class="muted small" style="margin-top:10px;">loading...</div>
    <pre id="summaryRaw" style="display:none;"></pre>
  </div>

  <table>
    <thead>
      <tr>
        <th>runId</th>
        <th>status</th>
        <th>updated</th>
        <th>shortcuts</th>
        <th>artifacts</th>
      </tr>
    </thead>
    <tbody>
      ${
        runs.length
          ? runs
              .map((r) => {
                const statusClass =
                  r.status === 'validated'
                    ? 'ok'
                    : r.status === 'generated'
                      ? 'muted'
                      : 'bad';

                const promptExists = r.artifacts.find((a) => a.name === 'prompt')?.exists;
                const validationExists = r.artifacts.find((a) => a.name === 'validation')?.exists;

                const tags = r.artifacts
                  .filter((a) => a.exists)
                  .map((a) => `<span class="tag">${a.name}</span>`)
                  .join('');

                return `
<tr>
  <td>
    <div><code>${r.runId}</code></div>
    <div class="muted" style="font-size:12px;">${r.runDir}</div>
  </td>
  <td class="status ${statusClass}">${r.status}</td>
  <td class="muted">${r.updatedAt}</td>
  <td>
    <div class="row">
      <a href="/ui/runs/${r.runId}" target="_blank">open run</a>
      ${promptExists ? `&nbsp;|&nbsp;<a href="/ui/runs/${r.runId}/artifacts/prompt" target="_blank">prompt</a>` : ''}
      ${validationExists ? `&nbsp;|&nbsp;<a href="/ui/runs/${r.runId}/artifacts/validation" target="_blank">validation</a>` : ''}
      &nbsp;|&nbsp;<a href="/runs/${r.runId}" target="_blank">api</a>
    </div>
  </td>
  <td>${tags || '<span class="muted">-</span>'}</td>
</tr>`;
              })
              .join('')
          : `<tr><td colspan="5" class="muted">No runs found. Check RUNS_DIR.</td></tr>`
      }
    </tbody>
  </table>

<script>
(async function () {
  const summaryBox = document.getElementById('summaryBox');
  const summaryRaw = document.getElementById('summaryRaw');
  const btn = document.getElementById('btnRefreshSummary');

  async function loadSummary() {
    summaryBox.textContent = 'loading...';
    summaryRaw.style.display = 'none';
    summaryRaw.textContent = '';
    btn.disabled = true;

    try {
      const res = await fetch('/runs/summary/validation');
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch { data = text; }

      if (!res.ok) {
        summaryBox.innerHTML = '<span class="bad">failed</span>';
        summaryRaw.style.display = 'block';
        summaryRaw.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
        return;
      }

      // 這裡不假設欄位長相，只要把 summary 與 raw 都顯示出來
      // 若你 summary API 有固定欄位（例如 okCount/failedCount/total），可在這裡再美化
      if (data && typeof data === 'object') {
        summaryBox.innerHTML = '<span class="ok">ok</span> — summary loaded';
        summaryRaw.style.display = 'block';
        summaryRaw.textContent = JSON.stringify(data, null, 2);
      } else {
        summaryBox.innerHTML = '<span class="ok">ok</span>';
        summaryRaw.style.display = 'block';
        summaryRaw.textContent = String(data);
      }
    } catch (e) {
      summaryBox.innerHTML = '<span class="bad">exception</span>';
      summaryRaw.style.display = 'block';
      summaryRaw.textContent = String(e && e.message ? e.message : e);
    } finally {
      btn.disabled = false;
    }
  }

  btn.addEventListener('click', loadSummary);
  await loadSummary();
})();
</script>

</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);
  }

  // ========== UI-1：run detail page ==========
  @Get('runs/:runId')
  runPage(@Param('runId') runId: string, @Res() res: Response) {
    const html = `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>GenVal Run ${runId}</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, -apple-system; margin: 24px; }
    .row { display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
    .pill { padding: 4px 10px; border: 1px solid #ddd; border-radius: 999px; }
    table { border-collapse: collapse; width: 100%; margin-top: 16px; }
    th, td { border: 1px solid #eee; padding: 10px; text-align: left; vertical-align: top; }
    th { background: #fafafa; }
    a { color: #0b57d0; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .muted { color: #666; }
    .ok { color: #137333; font-weight: 600; }
    .bad { color: #b3261e; font-weight: 600; }
    pre { background:#0b1020; color:#e6edf3; padding:12px; border-radius:10px; overflow:auto; max-height: 55vh; }
    .grid { display:grid; grid-template-columns: 1fr; gap:16px; }
    .card { border:1px solid #eee; border-radius:12px; padding:16px; }
    .btn { padding: 8px 12px; border:1px solid #ddd; border-radius:10px; background:#fff; cursor:pointer; }
    .btn:disabled { opacity:.6; cursor:not-allowed; }
    textarea { width: 100%; min-height: 180px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; padding: 10px; border-radius:10px; border:1px solid #ddd; }
    input[type="file"] { display:block; margin-top:8px; }
    .hr { height:1px; background:#eee; margin: 12px 0; }
    .small { font-size:12px; }
  </style>
</head>
<body>
  <div class="row">
    <div class="pill"><a href="/ui">← Runs</a></div>
    <div class="pill"><strong>runId</strong> <span class="muted">${runId}</span></div>
    <div class="pill"><strong>status</strong> <span id="status" class="muted">loading...</span></div>
    <div class="pill"><a href="/runs/${runId}" target="_blank">open JSON</a></div>
    <div class="pill"><a href="/ui/runs/${runId}/artifacts/prompt" target="_blank">prompt viewer</a></div>
    <div class="pill"><a href="/ui/runs/${runId}/artifacts/validation" target="_blank">validation viewer</a></div>
  </div>

  <div class="grid" style="margin-top:18px;">
    <div class="card">
      <h2 style="margin:0 0 10px 0;">Validate (upload submittedAnswers)</h2>
      <div class="muted small">
        你可以用兩種方式提供 submittedAnswers：貼 JSON 或上傳檔案（二選一即可）。
      </div>

      <div class="hr"></div>

      <div class="row" style="align-items:flex-start;">
        <div style="flex:1; min-width:320px;">
          <div class="small muted">Option A: Paste JSON (submittedAnswers)</div>
          <textarea id="ansText" placeholder='貼上 submittedAnswers.json 內容（完整 JSON）'></textarea>
        </div>

        <div style="flex:1; min-width:320px;">
          <div class="small muted">Option B: Upload file</div>
          <input id="ansFile" type="file" accept="application/json,.json" />
          <div class="small muted" style="margin-top:8px;">
            小技巧：用 expectedResults.json 模擬 IUT 時，直接上傳 expectedResults.json 即可。
          </div>

          <div class="hr"></div>

          <div class="row">
            <button id="btnValidate" class="btn">Run Validate</button>
            <button id="btnUseExpected" class="btn">Use expectedResults.json</button>
            <span id="validateHint" class="muted small"></span>
          </div>
        </div>
      </div>

      <div class="hr"></div>

      <div id="validateResult" class="small muted">尚未執行 validate。</div>
      <pre id="validateRaw" style="display:none;"></pre>
    </div>

    <div class="card">
      <div class="row" style="justify-content:space-between;">
        <h2 style="margin:0;">Artifacts</h2>
        <button id="copyRunJson" class="btn">Copy run JSON</button>
      </div>

      <table>
        <thead>
          <tr>
            <th>name</th>
            <th>file</th>
            <th>exists</th>
            <th>actions</th>
          </tr>
        </thead>
        <tbody id="artifacts">
          <tr><td colspan="4" class="muted">loading...</td></tr>
        </tbody>
      </table>

      <div style="margin-top:14px;">
        <h3 style="margin:0 0 8px 0;">Raw Run JSON</h3>
        <pre id="raw">loading...</pre>
      </div>
    </div>
  </div>

<script>
(async function () {
  const runId = ${JSON.stringify(runId)};

  const statusEl = document.getElementById('status');
  const tbody = document.getElementById('artifacts');
  const rawEl = document.getElementById('raw');
  const copyRunBtn = document.getElementById('copyRunJson');

  const ansText = document.getElementById('ansText');
  const ansFile = document.getElementById('ansFile');

  const btnValidate = document.getElementById('btnValidate');
  const btnUseExpected = document.getElementById('btnUseExpected');
  const validateHint = document.getElementById('validateHint');
  const validateResult = document.getElementById('validateResult');
  const validateRaw = document.getElementById('validateRaw');

  let runJson = null;

  async function loadRun() {
    const res = await fetch('/runs/' + runId);
    runJson = await res.json();

    statusEl.textContent = runJson.status || 'unknown';
    rawEl.textContent = JSON.stringify(runJson, null, 2);

    const artifacts = Array.isArray(runJson.artifacts) ? runJson.artifacts : [];
    if (!artifacts.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="muted">No artifacts</td></tr>';
      return;
    }

    tbody.innerHTML = artifacts.map(a => {
      const exists = !!a.exists;
      const existsHtml = exists ? '<span class="ok">true</span>' : '<span class="bad">false</span>';

      const viewerUrl = '/ui/runs/' + runId + '/artifacts/' + encodeURIComponent(a.name);
      const apiUrl = '/runs/' + runId + '/artifacts/' + encodeURIComponent(a.name);
      const dlUrl = apiUrl + '?download=1';

      return \`
        <tr>
          <td>\${a.name}</td>
          <td class="muted">\${a.file || ''}</td>
          <td>\${existsHtml}</td>
          <td>\${
            exists
              ? '<a target="_blank" href="' + viewerUrl + '">view</a> &nbsp;|&nbsp; <a target="_blank" href="' + apiUrl + '">api</a> &nbsp;|&nbsp; <a target="_blank" href="' + dlUrl + '">download</a>'
              : '<span class="muted">-</span>'
          }</td>
        </tr>
      \`;
    }).join('');
  }

  copyRunBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(rawEl.textContent);
    copyRunBtn.textContent = 'Copied';
    setTimeout(() => copyRunBtn.textContent = 'Copy run JSON', 1200);
  });

  function setBusy(busy, msg) {
    btnValidate.disabled = busy;
    btnUseExpected.disabled = busy;
    validateHint.textContent = msg || '';
  }

  function showValidateOutput(title, obj) {
    validateResult.innerHTML = title;
    validateRaw.style.display = 'block';
    validateRaw.textContent = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
  }

  async function fetchExpectedResultsAsFile() {
    const url = '/runs/' + runId + '/artifacts/expectedResults';
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch expectedResults.json');
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    return new File([blob], 'expectedResults.json', { type: 'application/json' });
  }

  async function validateWithFile(file) {
    const form = new FormData();
    form.append('submittedAnswers', file, file.name);

    const res = await fetch('/runs/' + runId + '/validate', {
      method: 'POST',
      body: form
    });

    const text = await res.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = text; }

    if (!res.ok) {
      showValidateOutput('<span class="bad">Validate failed</span>', parsed);
      return false;
    }

    showValidateOutput('<span class="ok">Validate ok</span> (server response)', parsed);
    return true;
  }

  async function validateFromUI() {
    setBusy(true, 'running...');
    validateRaw.style.display = 'none';
    validateRaw.textContent = '';
    validateResult.textContent = '執行中...';

    try {
      if (ansFile.files && ansFile.files[0]) {
        const ok = await validateWithFile(ansFile.files[0]);
        if (ok) await loadRun();
        return;
      }

      const txt = (ansText.value || '').trim();
      if (!txt) {
        showValidateOutput('<span class="bad">No input</span>：請貼 JSON 或上傳檔案', {});
        return;
      }

      let parsed;
      try { parsed = JSON.parse(txt); } catch {
        showValidateOutput('<span class="bad">Invalid JSON</span>', { message: 'textarea content is not valid JSON' });
        return;
      }

      const blob = new Blob([JSON.stringify(parsed, null, 2)], { type: 'application/json' });
      const file = new File([blob], 'submittedAnswers.json', { type: 'application/json' });

      const ok = await validateWithFile(file);
      if (ok) await loadRun();
    } catch (e) {
      showValidateOutput('<span class="bad">Exception</span>', { message: String(e && e.message ? e.message : e) });
    } finally {
      setBusy(false, '');
    }
  }

  btnValidate.addEventListener('click', validateFromUI);

  btnUseExpected.addEventListener('click', async () => {
    setBusy(true, 'fetching expectedResults...');
    try {
      const file = await fetchExpectedResultsAsFile();
      const ok = await validateWithFile(file);
      if (ok) {
        await loadRun();
        validateResult.innerHTML = '<span class="ok">Validate ok</span> — <a target="_blank" href="/ui/runs/' + runId + '/artifacts/validation">open validation viewer</a>';
      }
    } catch (e) {
      showValidateOutput('<span class="bad">Failed</span>', { message: String(e && e.message ? e.message : e) });
    } finally {
      setBusy(false, '');
    }
  });

  await loadRun();
})();
</script>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);
  }

  // ========== UI-2：artifact viewer ==========
  @Get('runs/:runId/artifacts/:name')
  artifactViewer(@Param('runId') runId: string, @Param('name') name: string, @Res() res: Response) {
    const html = `<!doctype html>
    <html lang="zh-Hant">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <title>Artifact ${name} - ${runId}</title>
      <style>
        body { font-family: ui-sans-serif, system-ui, -apple-system; margin: 24px; }
        .row { display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
        .pill { padding: 4px 10px; border: 1px solid #ddd; border-radius: 999px; }
        a { color: #0b57d0; text-decoration: none; }
        a:hover { text-decoration: underline; }
        .muted { color: #666; }
        button { padding: 6px 10px; }
        pre { background:#0b1020; color:#e6edf3; padding:12px; border-radius:10px; overflow:auto; max-height: 75vh; }
      </style>
    </head>
    <body>
      <div class="row">
        <div class="pill"><a href="/ui/runs/${runId}">← Back</a></div>
        <div class="pill"><strong>runId</strong> <span class="muted">${runId}</span></div>
        <div class="pill"><strong>artifact</strong> <span class="muted">${name}</span></div>
        <div class="pill"><a id="apiLink" target="_blank">open api</a></div>
        <div class="pill"><a id="dlLink" target="_blank">download</a></div>
        <button id="copy">Copy</button>
      </div>

      <h2 style="margin-top:16px;">Preview</h2>
      <pre id="content">loading...</pre>

    <script>
    (async function () {
      const runId = ${JSON.stringify(runId)};
      const name = ${JSON.stringify(name)};
      const apiUrl = '/runs/' + runId + '/artifacts/' + encodeURIComponent(name);

      document.getElementById('apiLink').href = apiUrl;
      document.getElementById('dlLink').href = apiUrl + '?download=1';

      const pre = document.getElementById('content');
      const copyBtn = document.getElementById('copy');

      const res = await fetch(apiUrl);
      const ct = res.headers.get('content-type') || '';

      let text;
      if (ct.includes('application/json')) {
        const json = await res.json();
        text = JSON.stringify(json, null, 2);
      } else {
        text = await res.text();
      }

      pre.textContent = text;

      copyBtn.addEventListener('click', async () => {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = 'Copied';
        setTimeout(() => copyBtn.textContent = 'Copy', 1200);
      });
    })();
    </script>
    </body>
    </html>`;

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.status(200).send(html);
      }

      // ========== UI-5-2：Create run page ==========
      @Get('gen')
      genPage(@Res() res: Response) {
        const html = `<!doctype html>
    <html lang="zh-Hant">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <title>Create Run</title>
      <style>
        body { font-family: ui-sans-serif, system-ui, -apple-system; margin: 24px; }
        .row { display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
        .pill { padding: 4px 10px; border: 1px solid #ddd; border-radius: 999px; }
        .card { border:1px solid #eee; border-radius:12px; padding:16px; margin-top:16px; }
        .btn { padding: 8px 12px; border:1px solid #ddd; border-radius:10px; background:#fff; cursor:pointer; }
        .btn:disabled { opacity:.6; cursor:not-allowed; }
        textarea { width: 100%; min-height: 320px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; padding: 10px; border-radius:10px; border:1px solid #ddd; }
        pre { background:#0b1020; color:#e6edf3; padding:12px; border-radius:10px; overflow:auto; max-height: 45vh; }
        .muted { color:#666; }
        .ok { color:#137333; font-weight:600; }
        .bad { color:#b3261e; font-weight:600; }
      </style>
    </head>
    <body>
      <div class="row">
        <div class="pill"><a href="/ui">← Runs</a></div>
        <div class="pill"><strong>Create Run</strong></div>
        <div class="pill"><a href="/ui/gen">/ui/gen</a></div>
      </div>

      <div class="card">
        <div class="muted" style="margin-bottom:8px;">
          貼上 registration.json（完整 JSON），送出後會呼叫 POST /gen，並自動跳轉到 /ui/runs/&lt;runId&gt;。
        </div>

        <textarea id="regText" placeholder="貼上 registration.json"></textarea>

        <div class="row" style="margin-top:12px;">
          <button id="btnCreate" class="btn">Create run</button>
          <span id="hint" class="muted"></span>
        </div>

        <pre id="out" style="display:none;"></pre>
      </div>

    <script>
    (async function () {
      const regText = document.getElementById('regText');
      const btnCreate = document.getElementById('btnCreate');
      const hint = document.getElementById('hint');
      const out = document.getElementById('out');

      function setBusy(busy, msg) {
        btnCreate.disabled = busy;
        hint.textContent = msg || '';
      }

      function show(obj) {
        out.style.display = 'block';
        out.textContent = typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
      }

      btnCreate.addEventListener('click', async () => {
        const txt = (regText.value || '').trim();
        if (!txt) return show({ error: 'registration is empty' });

        let parsed;
        try { parsed = JSON.parse(txt); } catch {
          return show({ error: 'registration is not valid JSON' });
        }

        setBusy(true, 'creating...');
        out.style.display = 'none';
        try {
          const res = await fetch('/gen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ registrationJson: JSON.stringify(parsed) })
          });

          const text = await res.text();
          let data;
          try { data = JSON.parse(text); } catch { data = text; }

          if (!res.ok) {
            show({ error: 'POST /gen failed', detail: data });
            return;
          }

          const runId = data?.runId;
          if (!runId) {
            show({ error: 'missing runId in response', data });
            return;
          }

          show({ status: 'ok', runId, runDir: data?.runDir });

          window.location.href = '/ui/runs/' + encodeURIComponent(runId);
        } catch (e) {
          show({ error: String(e && e.message ? e.message : e) });
        } finally {
          setBusy(false, '');
        }
      });
    })();
    </script>
    </body>
    </html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);
  }
}