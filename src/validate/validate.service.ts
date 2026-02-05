import { Injectable } from '@nestjs/common';
import { spawn } from 'child_process';
import { mkdir, writeFile, readFile, access } from 'fs/promises';
import { join, resolve } from 'path';
import { RunsService } from '../runs/runs.service';

type ValidateResult = {
  runId: string;
  runDir: string;
  status: 'validated';
  outputs: {
    validation?: unknown;
  };
  links: {
    run: string;
    validation: string;
    stdout: string;
    stderr: string;
  };
};

@Injectable()
export class ValidateService {
  private readonly genValCsproj: string;
  private readonly genValWorkDir: string;

  constructor(private readonly runsService: RunsService) {
    const root = process.env.GENVAL_ROOT;
    const csproj = process.env.GENVAL_APP_CSPROJ;

    if (!root) throw new Error('Missing env: GENVAL_ROOT');
    if (!csproj) throw new Error('Missing env: GENVAL_APP_CSPROJ');

    this.genValCsproj = resolve(csproj);
    // 這個 cwd 很重要：讓 GenVal 正確找到 sharedappsettings.json（依你 repo 結構）
    this.genValWorkDir = resolve(root, 'gen-val/samples/GenValAppRunner/src');
  }

  async validate(runId: string, submittedAnswersRaw: string): Promise<ValidateResult> {
    const runDir = await this.runsService.ensureRunExists(runId);

    // 確保 runDir 存在（保守）
    await mkdir(runDir, { recursive: true });

    // 驗證 JSON
    let parsed: unknown;
    try {
      parsed = JSON.parse(submittedAnswersRaw);
    } catch {
      throw new Error('submittedAnswers is not valid JSON');
    }

    const submittedAnswersPath = join(runDir, 'submittedAnswers.json');
    await writeFile(submittedAnswersPath, JSON.stringify(parsed, null, 2), 'utf-8');

    // GenVal Validate 需要 internalProjection.json
    const internalProjectionPath = join(runDir, 'internalProjection.json');
    await access(internalProjectionPath); // 不存在會直接 throw，避免跑到一半才發現

    const stdoutPath = join(runDir, 'stdout.log');
    const stderrPath = join(runDir, 'stderr.log');

    const args = [
      'run',
      '--project',
      this.genValCsproj,
      '--',
      '-n',
      internalProjectionPath,
      '-b',
      submittedAnswersPath,
    ];

    const { code } = await this.spawnAndCapture('dotnet', args, {
      cwd: this.genValWorkDir,
      stdoutPath,
      stderrPath,
      timeoutMs: 10 * 60 * 1000, // validate 有時會比較久
    });

    if (code !== 0) {
      throw new Error(`Validate failed (exit code ${code}). See logs in ${runDir}`);
    }

    const validation = await this.tryReadJson(join(runDir, 'validation.json'));

    return {
      runId,
      runDir,
      status: 'validated',
      outputs: { validation },
      links: {
        run: `/runs/${runId}`,
        validation: `/runs/${runId}/artifacts/validation`,
        stdout: `/runs/${runId}/artifacts/stdout`,
        stderr: `/runs/${runId}/artifacts/stderr`,
      },
    };
  }

  private async tryReadJson(path: string) {
    try {
      await access(path);
      const raw = await readFile(path, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  private spawnAndCapture(
    cmd: string,
    args: string[],
    opts: { cwd: string; stdoutPath: string; stderrPath: string; timeoutMs: number },
  ): Promise<{ code: number | null }> {
    return new Promise((resolvePromise, rejectPromise) => {
      const child = spawn(cmd, args, {
        cwd: opts.cwd,
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];

      const timeout = setTimeout(() => {
        child.kill('SIGKILL');
        rejectPromise(new Error(`Process timed out after ${opts.timeoutMs}ms`));
      }, opts.timeoutMs);

      child.stdout.on('data', (d) => stdoutChunks.push(Buffer.from(d)));
      child.stderr.on('data', (d) => stderrChunks.push(Buffer.from(d)));

      child.on('error', (err) => {
        clearTimeout(timeout);
        rejectPromise(err);
      });

      child.on('close', async (code) => {
        clearTimeout(timeout);
        try {
          await writeFile(opts.stdoutPath, Buffer.concat(stdoutChunks));
          await writeFile(opts.stderrPath, Buffer.concat(stderrChunks));
        } catch {
          // ignore
        }
        resolvePromise({ code });
      });
    });
  }
}