import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, writeFile, readFile, access } from 'fs/promises';
import { join, resolve } from 'path';
import { spawn } from 'child_process';

type GenOutputs = {
  prompt?: unknown;
  expectedResults?: unknown;
};

type GenerateInput = {
  registrationJson: string;
  runId?: string;
};

@Injectable()
export class GenService {
  private readonly genvalRoot: string;
  private readonly genValCsproj: string;
  private readonly genValWorkDir: string;
  private readonly runsDir: string;

  constructor() {
    this.genvalRoot = process.env.GENVAL_ROOT || '';
    this.genValCsproj = process.env.GENVAL_APP_CSPROJ || '';
    this.runsDir = process.env.RUNS_DIR || '';

    if (!this.genvalRoot) throw new Error('Missing env: GENVAL_ROOT');
    if (!this.genValCsproj) throw new Error('Missing env: GENVAL_APP_CSPROJ');
    if (!this.runsDir) throw new Error('Missing env: RUNS_DIR');

    // dotnet run 的 cwd：用 GenValAppRunner 的 src，確保能找到相對設定檔
    this.genValWorkDir = resolve(
      this.genvalRoot,
      'gen-val/samples/GenValAppRunner/src',
    );
  }

  async generate(input: GenerateInput) {
    const runId = input.runId ?? randomUUID();

    // 固定寫到 RUNS_DIR/runId
    const runDir = join(this.runsDir, runId);
    await mkdir(runDir, { recursive: true });

    // 驗證 JSON（避免寫入垃圾）
    let parsed: unknown;
    try {
      parsed = JSON.parse(input.registrationJson);
    } catch {
      throw new Error('registrationJson is not valid JSON');
    }

    const registrationPath = join(runDir, 'registration.json');
    await writeFile(registrationPath, JSON.stringify(parsed, null, 2), 'utf-8');

    const stdoutPath = join(runDir, 'gen.stdout.log');
    const stderrPath = join(runDir, 'gen.stderr.log');

    const args = [
      'run',
      '--project',
      this.genValCsproj,
      '--',
      '-g',
      registrationPath,
    ];

    const { code } = await this.spawnAndCapture('dotnet', args, {
      cwd: this.genValWorkDir,
      stdoutPath,
      stderrPath,
      timeoutMs: 15 * 60 * 1000, // 先放寬，之後再調
    });

    if (code !== 0) {
      // gen-val 若有 error.json/error.txt 也會在 runDir
      throw new Error(
        `GenVal generate failed (exit code ${code}). See ${stdoutPath} / ${stderrPath}`,
      );
    }

    // 只回傳對 IUT 端有用的 prompt/expectedResults；internalProjection 留在 server 端 runDir
    const outputs: GenOutputs = {};
    outputs.prompt = await this.tryReadJson(join(runDir, 'prompt.json'));
    outputs.expectedResults = await this.tryReadJson(join(runDir, 'expectedResults.json'));

    return {
      runId,
      runDir,
      outputs,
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