// src/ui/ui-runs.service.ts
import { Injectable } from '@nestjs/common';
import { readdir, stat, readFile } from 'fs/promises';
import { join, resolve } from 'path';

type ArtifactItem = { name: string; file: string; exists: boolean };

export type RunSummary = {
  runId: string;
  runDir: string;
  status: string;
  updatedAt: string; // ISO
  artifacts: ArtifactItem[];
};

function safeIso(d: Date) {
  return isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

@Injectable()
export class UiRunsService {
  private getRunsDir(): string {
    const runsDir = process.env.RUNS_DIR;
    if (!runsDir) throw new Error('Missing env: RUNS_DIR');
    return resolve(runsDir);
  }

  async listRecentRuns(limit = 30): Promise<RunSummary[]> {
    const runsDir = this.getRunsDir();

    // RUNS_DIR 下每個子資料夾就是一個 runId
    const entries = await readdir(runsDir, { withFileTypes: true });
    const runDirs = entries.filter((e) => e.isDirectory()).map((e) => e.name);

    // 依 mtime 排序（最新在前）
    const withTimes = await Promise.all(
      runDirs.map(async (runId) => {
        const dir = join(runsDir, runId);
        const st = await stat(dir);
        return { runId, dir, mtimeMs: st.mtimeMs };
      }),
    );

    withTimes.sort((a, b) => b.mtimeMs - a.mtimeMs);

    const picked = withTimes.slice(0, Math.max(1, limit));
    const results: RunSummary[] = [];

    for (const r of picked) {
      const summary = await this.readRunSummary(r.runId);
      results.push(summary);
    }

    return results;
  }

  async readRunSummary(runId: string): Promise<RunSummary> {
    const runsDir = this.getRunsDir();
    const runDir = join(runsDir, runId);

    // 讀 status（你目前 /runs/:runId 是用 service 算的；UI 這邊用 artifacts 推估也可）
    // 我們做最穩健：看 validation.json / prompt.json / registration.json 存不存在推狀態
    const artifacts = await this.listArtifacts(runId);

    const has = (name: string) => artifacts.find((a) => a.name === name)?.exists;
    const status = has('validation')
      ? 'validated'
      : has('prompt')
        ? 'generated'
        : has('registration')
          ? 'created'
          : 'unknown';

    // updatedAt：取資料夾 mtime
    let updatedAt = new Date(0).toISOString();
    try {
      const st = await stat(runDir);
      updatedAt = safeIso(st.mtime);
    } catch {
      // ignore
    }

    return {
      runId,
      runDir,
      status,
      updatedAt,
      artifacts,
    };
  }

  private async listArtifacts(runId: string): Promise<ArtifactItem[]> {
    const runsDir = this.getRunsDir();
    const runDir = join(runsDir, runId);

    // 與 artifacts.catalog.ts 一致即可；這裡避免 import 互相依賴，直接列同一套
    const catalog: Array<{ name: ArtifactItem['name']; file: string }> = [
      { name: 'registration', file: 'registration.json' },
      { name: 'prompt', file: 'prompt.json' },
      { name: 'expectedResults', file: 'expectedResults.json' },
      { name: 'internalProjection', file: 'internalProjection.json' },
      { name: 'submittedAnswers', file: 'submittedAnswers.json' },
      { name: 'validation', file: 'validation.json' },
      { name: 'stdout', file: 'stdout.log' },
      { name: 'stderr', file: 'stderr.log' },
    ];

    const items: ArtifactItem[] = [];
    for (const c of catalog) {
      try {
        await stat(join(runDir, c.file));
        items.push({ name: c.name, file: c.file, exists: true });
      } catch {
        items.push({ name: c.name, file: c.file, exists: false });
      }
    }
    return items;
  }
}