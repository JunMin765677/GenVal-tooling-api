// src/runs/runs.service.ts
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { access, readdir, readFile, stat } from 'fs/promises';
import { join, resolve, basename } from 'path';
import type { Response } from 'express';

export type ArtifactName =
  | 'registration'
  | 'prompt'
  | 'expectedResults'
  | 'internalProjection'
  | 'submittedAnswers'
  | 'validation'
  | 'stdout'
  | 'stderr';

type ArtifactInfo = {
  exists: boolean;
  path: string;
  bytes?: number;
  updatedAt?: string;
};

type RunSummary = {
  runId: string;
  runDir: string;
  status: 'generated' | 'validated' | 'error' | 'unknown';
  artifacts: {
    registration: ArtifactInfo;
    prompt: ArtifactInfo;
    expectedResults: ArtifactInfo;
    internalProjection: ArtifactInfo;
    submittedAnswers: ArtifactInfo;
    validation: ArtifactInfo;
    errorJson: ArtifactInfo;
    errorTxt: ArtifactInfo;
    stdout: ArtifactInfo;
    stderr: ArtifactInfo;
  };
};

const ARTIFACT_MAP: Record<
  ArtifactName,
  { file: string; contentType: string; isJson: boolean }
> = {
  registration: {
    file: 'registration.json',
    contentType: 'application/json; charset=utf-8',
    isJson: true,
  },
  prompt: {
    file: 'prompt.json',
    contentType: 'application/json; charset=utf-8',
    isJson: true,
  },
  expectedResults: {
    file: 'expectedResults.json',
    contentType: 'application/json; charset=utf-8',
    isJson: true,
  },
  internalProjection: {
    file: 'internalProjection.json',
    contentType: 'application/json; charset=utf-8',
    isJson: true,
  },
  submittedAnswers: {
    file: 'submittedAnswers.json',
    contentType: 'application/json; charset=utf-8',
    isJson: true,
  },
  validation: {
    file: 'validation.json',
    contentType: 'application/json; charset=utf-8',
    isJson: true,
  },
  stdout: { file: 'stdout.log', contentType: 'text/plain; charset=utf-8', isJson: false },
  stderr: { file: 'stderr.log', contentType: 'text/plain; charset=utf-8', isJson: false },
};

@Injectable()
export class RunsService {
  private readonly runsDir: string;

  constructor() {
    const v = process.env.RUNS_DIR;
    if (!v) throw new Error('Missing env: RUNS_DIR');
    this.runsDir = resolve(v);
  }

  /**
   * Very strict runId guard:
   * - must be string
   * - no path separators
   * - no '..'
   * - length >= 8
   */
  private normalizeRunId(runId: string) {
    if (!runId || typeof runId !== 'string') {
      throw new BadRequestException('runId is required');
    }
    if (runId.length < 8) {
      throw new BadRequestException('Invalid runId');
    }
    // basename() strips path, so if it changes, it means input had path separators.
    if (basename(runId) !== runId) {
      throw new BadRequestException('Invalid runId (path not allowed)');
    }
    if (runId.includes('..')) {
      throw new BadRequestException('Invalid runId (path traversal)');
    }
    return runId;
  }

  getRunDir(runId: string) {
    const id = this.normalizeRunId(runId);
    return join(this.runsDir, id);
  }

  async ensureRunExists(runId: string) {
    const dir = this.getRunDir(runId);
    try {
      await access(dir);
      return dir;
    } catch {
      throw new NotFoundException(`runId not found: ${runId}`);
    }
  }

  // ---- API-friendly naming ----

  /**
   * GET /runs/:runId
   */
  async getRun(runId: string) {
    return this.listRun(runId);
  }

  /**
   * Keep your existing method (used by getRun).
   */
  async listRun(runId: string) {
    const dir = await this.ensureRunExists(runId);
    const files = await readdir(dir);

    const artifacts = (Object.keys(ARTIFACT_MAP) as ArtifactName[]).map(
      (name) => {
        const f = ARTIFACT_MAP[name].file;
        return { name, file: f, exists: files.includes(f) };
      },
    );

    const status = artifacts.find((a) => a.name === 'validation' && a.exists)
      ? 'validated'
      : 'generated';

    return { runId, runDir: dir, status, artifacts };
  }

  getArtifactMeta(name: string) {
    const key = name as ArtifactName;
    if (!ARTIFACT_MAP[key]) throw new NotFoundException(`Unknown artifact: ${name}`);
    return ARTIFACT_MAP[key];
  }

  async readArtifact(runId: string, name: string) {
    const dir = await this.ensureRunExists(runId);
    const meta = this.getArtifactMeta(name);
    const path = join(dir, meta.file);

    try {
      await access(path);
    } catch {
      throw new NotFoundException(`artifact not found: ${name}`);
    }

    const raw = await readFile(path, 'utf-8');
    if (meta.isJson) {
      try {
        return { meta, body: JSON.parse(raw) };
      } catch {
        return { meta, body: raw };
      }
    }
    return { meta, body: raw };
  }

  /**
   * GET /runs/:runId/artifacts/:name
   * Supports ?download=1 at controller level.
   */
  async streamArtifact(
    runId: string,
    name: string,
    download: boolean,
    res: Response,
  ) {
    const { meta, body } = await this.readArtifact(runId, name);

    res.setHeader('Content-Type', meta.contentType);
    if (download) {
      const filename = meta.file;
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    }

    // If JSON, return pretty JSON; if string, return as-is.
    if (meta.isJson) {
      if (typeof body === 'string') return res.status(200).send(body);
      return res.status(200).send(JSON.stringify(body, null, 2));
    }

    return res.status(200).send(String(body ?? ''));
  }

  /**
   * This is your richer run summary (UI uses it).
   * IMPORTANT: ensureRunExists first to prevent ENOENT from accidental route matches.
   */
  async getRunSummary(runId: string): Promise<RunSummary> {
    const runDir = await this.ensureRunExists(runId);

    const artifacts = {
      registration: await this.describe(join(runDir, 'registration.json')),
      prompt: await this.describe(join(runDir, 'prompt.json')),
      expectedResults: await this.describe(join(runDir, 'expectedResults.json')),
      internalProjection: await this.describe(join(runDir, 'internalProjection.json')),
      submittedAnswers: await this.describe(join(runDir, 'submittedAnswers.json')),
      validation: await this.describe(join(runDir, 'validation.json')),
      errorJson: await this.describe(join(runDir, 'error.json')),
      errorTxt: await this.describe(join(runDir, 'error.txt')),
      stdout: await this.describe(join(runDir, 'stdout.log')),
      stderr: await this.describe(join(runDir, 'stderr.log')),
    } satisfies RunSummary['artifacts'];

    const status: RunSummary['status'] =
      artifacts.validation.exists
        ? 'validated'
        : artifacts.errorJson.exists || artifacts.errorTxt.exists
          ? 'error'
          : artifacts.prompt.exists
            ? 'generated'
            : 'unknown';

    return { runId, runDir, status, artifacts };
  }

  async getRunSummaryLight(runId: string) {
    // alias: if controller wants "summary" endpoint
    return this.getRunSummary(runId);
  }

  /**
   * GET /runs/:runId/summary/validation
   * A conservative summary that does NOT assume a specific validation.json schema.
   */
  async getRunValidationSummary(runId: string) {
    const runDir = await this.ensureRunExists(runId);
    const validationPath = join(runDir, 'validation.json');

    try {
      await access(validationPath);
    } catch {
      throw new NotFoundException('validation.json not found for this run');
    }

    const raw = await readFile(validationPath, 'utf-8');

    let json: any = null;
    try {
      json = JSON.parse(raw);
    } catch {
      // If JSON is corrupted, still return something useful.
      return {
        runId,
        ok: false,
        reason: 'validation.json is not valid JSON',
        bytes: (await stat(validationPath)).size,
      };
    }

    // Minimal metadata
    const algorithm = json?.algorithm ?? null;
    const revision = json?.revision ?? null;
    const isSample = json?.isSample ?? null;

    // Heuristic pass/fail counting (best-effort)
    const counts = this.countValidationHeuristically(json);

    return {
      runId,
      ok: true,
      algorithm,
      revision,
      isSample,
      counts,
    };
  }

  /**
   * GET /runs/summary/validation
   * Global snapshot across recent runs.
   */
  async getGlobalValidationSummary(limit = 50) {
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 50));

    let dirs: string[] = [];
    try {
      dirs = await readdir(this.runsDir);
    } catch {
      // runsDir missing or not readable
      return {
        runsDir: this.runsDir,
        ok: false,
        message: 'RUNS_DIR is not readable',
      };
    }

    // Only plausible run folders: UUID-like or length>=8; keep simple.
    const candidates = dirs
      .filter((d) => typeof d === 'string' && d.length >= 8 && basename(d) === d && !d.includes('..'))
      .slice(0, 5000);

    // Sort by folder mtime desc (best-effort)
    const withMtime = await Promise.all(
      candidates.map(async (d) => {
        const p = join(this.runsDir, d);
        try {
          const s = await stat(p);
          return { d, t: s.mtimeMs };
        } catch {
          return { d, t: 0 };
        }
      }),
    );

    withMtime.sort((a, b) => b.t - a.t);
    const picked = withMtime.slice(0, safeLimit).map((x) => x.d);

    let validated = 0;
    let generated = 0;
    let error = 0;
    let unknown = 0;

    const items = await Promise.all(
      picked.map(async (runId) => {
        try {
          const s = await this.getRunSummary(runId);
          switch (s.status) {
            case 'validated':
              validated++;
              break;
            case 'generated':
              generated++;
              break;
            case 'error':
              error++;
              break;
            default:
              unknown++;
          }
          return {
            runId,
            status: s.status,
            updatedAt:
              s.artifacts.validation.updatedAt ||
              s.artifacts.prompt.updatedAt ||
              null,
          };
        } catch (e: any) {
          unknown++;
          return { runId, status: 'unknown', updatedAt: null };
        }
      }),
    );

    return {
      runsDir: this.runsDir,
      ok: true,
      limit: safeLimit,
      totals: { validated, generated, error, unknown },
      items,
    };
  }

  // ---- legacy helper kept, but hardened ----
  async getRunDirOrThrow(runId: string): Promise<string> {
    // Make it consistent with ensureRunExists + normalizeRunId
    const dir = await this.ensureRunExists(runId);
    return dir;
  }

  private async describe(path: string): Promise<ArtifactInfo> {
    try {
      await access(path);
      const s = await stat(path);
      return {
        exists: true,
        path,
        bytes: s.size,
        updatedAt: s.mtime.toISOString(),
      };
    } catch {
      return { exists: false, path };
    }
  }

  /**
   * Best-effort validation result counting.
   * We DO NOT assume schema. We traverse object and count typical indicators:
   * - boolean fields named passed/testPassed
   * - string fields named result/disposition with pass/fail-like values
   */
  private countValidationHeuristically(root: any) {
    const counters = {
      passed: 0,
      failed: 0,
      totalFlags: 0,
    };

    const stack: any[] = [root];
    const seen = new Set<any>();

    while (stack.length) {
      const cur = stack.pop();
      if (!cur || typeof cur !== 'object') continue;
      if (seen.has(cur)) continue;
      seen.add(cur);

      for (const [k, v] of Object.entries(cur)) {
        if (v && typeof v === 'object') {
          stack.push(v);
          continue;
        }

        const key = String(k).toLowerCase();

        // boolean indicators
        if ((key === 'passed' || key === 'testpassed') && typeof v === 'boolean') {
          counters.totalFlags++;
          if (v) counters.passed++;
          else counters.failed++;
          continue;
        }

        // string indicators
        if ((key === 'result' || key === 'disposition' || key === 'status') && typeof v === 'string') {
          const val = v.toLowerCase();
          if (val.includes('pass')) {
            counters.totalFlags++;
            counters.passed++;
          } else if (val.includes('fail')) {
            counters.totalFlags++;
            counters.failed++;
          }
        }
      }
    }

    return counters;
  }
}