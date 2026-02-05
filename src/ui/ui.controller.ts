// src/ui/ui.controller.ts
import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { UiRunsService } from './ui-runs.service';
import { escapeHtml, layout, setUiHtmlHeaders } from './ui.view';

@Controller('ui')
export class UiController {
  constructor(private readonly uiRuns: UiRunsService) {}

  @Get()
  async index(@Query('limit') limitRaw: string | undefined, @Res() res: Response) {
    const limit = Math.min(200, Math.max(1, Number(limitRaw || 30) || 30));
    const runs = await this.uiRuns.listRecentRuns(limit);

    const body = `
  <div class="row">
    <div class="pill"><strong>Runs</strong> <span class="muted">(latest ${limit})</span></div>
    <div class="pill"><a href="/ui?limit=30">30</a></div>
    <div class="pill"><a href="/ui?limit=60">60</a></div>
    <div class="pill"><a href="/ui?limit=120">120</a></div>
    <div class="pill"><a href="/ui?limit=200">200</a></div>
    <div class="pill"><a href="/ui/gen" target="_blank" rel="noreferrer">+ Create run</a></div>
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
                    : r.status === 'generated' || r.status === 'created'
                      ? 'muted'
                      : 'bad';

                const runId = escapeHtml(r.runId);
                const runDir = escapeHtml(r.runDir);
                const status = escapeHtml(r.status);
                const updatedAt = escapeHtml(r.updatedAt);

                const promptExists = r.artifacts.find((a) => a.name === 'prompt')?.exists;
                const validationExists = r.artifacts.find((a) => a.name === 'validation')?.exists;

                const tags = r.artifacts
                  .filter((a) => a.exists)
                  .map((a) => `<span class="tag">${escapeHtml(a.name)}</span>`)
                  .join('');

                const runIdUrl = encodeURIComponent(r.runId);

                return `
<tr>
  <td>
    <div class="row" style="gap:10px;">
      <code>${runId}</code>
      <button class="btn small" data-copy="${runId}">Copy</button>
    </div>
    <div class="muted small">${runDir}</div>
  </td>
  <td class="status ${statusClass}">${status}</td>
  <td class="muted">${updatedAt}</td>
  <td>
    <div class="row">
      <a href="/ui/runs/${runIdUrl}" target="_blank" rel="noreferrer">open run</a>
      ${promptExists ? `&nbsp;|&nbsp;<a href="/ui/runs/${runIdUrl}/artifacts/prompt" target="_blank" rel="noreferrer">prompt</a>` : ''}
      ${validationExists ? `&nbsp;|&nbsp;<a href="/ui/runs/${runIdUrl}/artifacts/validation" target="_blank" rel="noreferrer">validation</a>` : ''}
      &nbsp;|&nbsp;<a href="/runs/${runIdUrl}" target="_blank" rel="noreferrer">api</a>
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
`;

    const script = `
(async function () {
  // ---- copy buttons (runId) ----
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const v = btn.getAttribute('data-copy') || '';
      try {
        await navigator.clipboard.writeText(v);
        const old = btn.textContent || 'Copy';
        btn.textContent = 'Copied';
        setTimeout(() => (btn.textContent = old), 900);
      } catch {
        // fallback: select text in a temporary input
        const i = document.createElement('input');
        i.value = v;
        document.body.appendChild(i);
        i.select();
        document.execCommand('copy');
        document.body.removeChild(i);
        const old = btn.textContent || 'Copy';
        btn.textContent = 'Copied';
        setTimeout(() => (btn.textContent = old), 900);
      }
    });
  });

  const summaryBox = document.getElementById('summaryBox');
  const summaryRaw = document.getElementById('summaryRaw');
  const btn = document.getElementById('btnRefreshSummary');

  async function withTimeout(promiseFactory, ms) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try {
      return await promiseFactory(ac.signal);
    } finally {
      clearTimeout(t);
    }
  }

  async function loadSummary() {
    summaryBox.textContent = 'loading...';
    summaryRaw.style.display = 'none';
    summaryRaw.textContent = '';
    btn.disabled = true;

    try {
      const res = await withTimeout((signal) => fetch('/runs/summary/validation', { signal }), 8000);
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch { data = text; }

      if (!res.ok) {
        summaryBox.innerHTML = '<span class="bad">failed</span>';
        summaryRaw.style.display = 'block';
        summaryRaw.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
        return;
      }

      // 若有常見欄位就美化；沒有就顯示 generic ok
      if (data && typeof data === 'object' && (data.total || data.okCount || data.failedCount || data.ok || data.failed)) {
        const ok = Number(data.okCount ?? data.ok ?? 0) || 0;
        const failed = Number(data.failedCount ?? data.failed ?? 0) || 0;
        const total = Number(data.total ?? (ok + failed)) || (ok + failed);
        summaryBox.innerHTML = '<span class="ok">ok</span> — ' + ok + ' ok / ' + failed + ' failed / ' + total + ' total';
      } else {
        summaryBox.innerHTML = '<span class="ok">ok</span> — summary loaded';
      }

      summaryRaw.style.display = 'block';
      summaryRaw.textContent = typeof data === 'string' ? String(data) : JSON.stringify(data, null, 2);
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
`;

    const html = layout({
      title: 'GenVal Runs',
      body,
      script,
    });

    setUiHtmlHeaders(res);
    return res.status(200).send(html);
  }

  // ========== UI-1：run detail page ==========
  @Get('runs/:runId')
  runPage(@Param('runId') runId: string, @Res() res: Response) {
    const runIdEsc = escapeHtml(runId);
    const runIdUrl = encodeURIComponent(runId);

    const body = `
  <div class="row">
    <div class="pill"><a href="/ui">← Runs</a></div>
    <div class="pill"><strong>runId</strong> <span class="muted">${runIdEsc}</span></div>
    <div class="pill"><strong>status</strong> <span id="status" class="muted">loading...</span></div>
    <div class="pill"><a href="/runs/${runIdUrl}" target="_blank" rel="noreferrer">open JSON</a></div>
    <div class="pill"><a href="/ui/runs/${runIdUrl}/artifacts/prompt" target="_blank" rel="noreferrer">prompt viewer</a></div>
    <div class="pill"><a href="/ui/runs/${runIdUrl}/artifacts/validation" target="_blank" rel="noreferrer">validation viewer</a></div>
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
          <textarea id="ansText" placeholder="貼上 submittedAnswers.json 內容（完整 JSON）"></textarea>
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
`;

    const script = `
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

  async function withTimeout(promiseFactory, ms) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try { return await promiseFactory(ac.signal); } finally { clearTimeout(t); }
  }

  async function loadRun() {
    const res = await withTimeout((signal) => fetch('/runs/' + encodeURIComponent(runId), { signal }), 8000);
    runJson = await res.json();

    statusEl.textContent = runJson.status || 'unknown';
    rawEl.textContent = JSON.stringify(runJson, null, 2);

    const artifacts = Array.isArray(runJson.artifacts) ? runJson.artifacts : [];
    if (!artifacts.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="muted">No artifacts</td></tr>';
      return;
    }

    // escape helper inside browser
    const esc = (s) => String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');

    tbody.innerHTML = artifacts.map(a => {
      const name = String(a.name ?? '');
      const file = String(a.file ?? '');
      const exists = !!a.exists;
      const existsHtml = exists ? '<span class="ok">true</span>' : '<span class="bad">false</span>';

      const viewerUrl = '/ui/runs/' + encodeURIComponent(runId) + '/artifacts/' + encodeURIComponent(name);
      const apiUrl = '/runs/' + encodeURIComponent(runId) + '/artifacts/' + encodeURIComponent(name);
      const dlUrl = apiUrl + '?download=1';

      return \`
        <tr>
          <td><code>\${esc(name)}</code></td>
          <td class="muted">\${esc(file)}</td>
          <td>\${existsHtml}</td>
          <td>\${
            exists
              ? '<a target="_blank" rel="noreferrer" href="' + viewerUrl + '">view</a> &nbsp;|&nbsp; <a target="_blank" rel="noreferrer" href="' + apiUrl + '">api</a> &nbsp;|&nbsp; <a target="_blank" rel="noreferrer" href="' + dlUrl + '">download</a>'
              : '<span class="muted">-</span>'
          }</td>
        </tr>
      \`;
    }).join('');
  }

  copyRunBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(rawEl.textContent || '');
    copyRunBtn.textContent = 'Copied';
    setTimeout(() => (copyRunBtn.textContent = 'Copy run JSON'), 1200);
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
    const url = '/runs/' + encodeURIComponent(runId) + '/artifacts/expectedResults';
    const res = await withTimeout((signal) => fetch(url, { signal }), 8000);
    if (!res.ok) throw new Error('Failed to fetch expectedResults.json');
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    return new File([blob], 'expectedResults.json', { type: 'application/json' });
  }

  async function validateWithFile(file) {
    const form = new FormData();
    form.append('submittedAnswers', file, file.name);

    const res = await withTimeout(
      (signal) => fetch('/runs/' + encodeURIComponent(runId) + '/validate', { method: 'POST', body: form, signal }),
      30000
    );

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
        validateResult.innerHTML =
          '<span class="ok">Validate ok</span> — <a target="_blank" rel="noreferrer" href="/ui/runs/' +
          encodeURIComponent(runId) +
          '/artifacts/validation">open validation viewer</a>';
      }
    } catch (e) {
      showValidateOutput('<span class="bad">Failed</span>', { message: String(e && e.message ? e.message : e) });
    } finally {
      setBusy(false, '');
    }
  });

  await loadRun();
})();
`;

    const html = layout({
      title: `GenVal Run ${runId}`,
      body,
      script,
      headExtra: `
<style>
  /* page-specific (kept minimal) */
  .grid { display:grid; grid-template-columns: 1fr; gap:16px; }
  textarea {
    width: 100%;
    min-height: 180px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    padding: 10px;
    border-radius:10px;
    border:1px solid var(--border);
    background: var(--card);
    color: var(--fg);
  }
  input[type="file"] { display:block; margin-top:8px; }
  .hr { height:1px; background:var(--border); margin: 12px 0; }
  .status { font-weight:700; }
</style>
`,
    });

    setUiHtmlHeaders(res);
    return res.status(200).send(html);
  }

  // ========== UI-2：artifact viewer ==========
  @Get('runs/:runId/artifacts/:name')
  artifactViewer(@Param('runId') runId: string, @Param('name') name: string, @Res() res: Response) {
    const runIdEsc = escapeHtml(runId);
    const nameEsc = escapeHtml(name);
    const runIdUrl = encodeURIComponent(runId);

    const body = `
  <div class="row">
    <div class="pill"><a href="/ui/runs/${runIdUrl}">← Back</a></div>
    <div class="pill"><strong>runId</strong> <span class="muted">${runIdEsc}</span></div>
    <div class="pill"><strong>artifact</strong> <span class="muted">${nameEsc}</span></div>
    <div class="pill"><a id="apiLink" target="_blank" rel="noreferrer">open api</a></div>
    <div class="pill"><a id="dlLink" target="_blank" rel="noreferrer">download</a></div>
    <button id="copy" class="btn small">Copy</button>
  </div>

  <h2 style="margin-top:16px;">Preview</h2>
  <pre id="content">loading...</pre>
`;

    const script = `
(async function () {
  const runId = ${JSON.stringify(runId)};
  const name = ${JSON.stringify(name)};
  const apiUrl = '/runs/' + encodeURIComponent(runId) + '/artifacts/' + encodeURIComponent(name);

  document.getElementById('apiLink').href = apiUrl;
  document.getElementById('dlLink').href = apiUrl + '?download=1';

  const pre = document.getElementById('content');
  const copyBtn = document.getElementById('copy');

  async function withTimeout(promiseFactory, ms) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try { return await promiseFactory(ac.signal); } finally { clearTimeout(t); }
  }

  const res = await withTimeout((signal) => fetch(apiUrl, { signal }), 8000);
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
    setTimeout(() => (copyBtn.textContent = 'Copy'), 1200);
  });
})();
`;

    const html = layout({
      title: `Artifact ${name} - ${runId}`,
      body,
      script,
    });

    setUiHtmlHeaders(res);
    return res.status(200).send(html);
  }

  // ========== UI-5-2：Create run page ==========
  @Get('gen')
  genPage(@Res() res: Response) {
    const body = `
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
`;

    const script = `
(async function () {
  const regText = document.getElementById('regText');
  const btnCreate = document.getElementById('btnCreate');
  const hint = document.getElementById('hint');
  const out = document.getElementById('out');

  async function withTimeout(promiseFactory, ms) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try { return await promiseFactory(ac.signal); } finally { clearTimeout(t); }
  }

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
      const res = await withTimeout((signal) =>
        fetch('/gen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ registrationJson: JSON.stringify(parsed) }),
          signal
        }),
        15000
      );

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
`;

    const html = layout({
      title: 'Create Run',
      body,
      script,
      headExtra: `
<style>
  textarea {
    width: 100%;
    min-height: 320px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    padding: 10px;
    border-radius:10px;
    border:1px solid var(--border);
    background: var(--card);
    color: var(--fg);
  }
</style>
`,
    });

    setUiHtmlHeaders(res);
    return res.status(200).send(html);
  }
}