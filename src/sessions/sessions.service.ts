// src/sessions/sessions.service.ts
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { access, readFile } from 'fs/promises';
import { join } from 'path';
import { GenService } from '../gen/gen.service';
import { RunsService } from '../runs/runs.service';
import { ValidateService } from '../validate/validate.service';
import { CreateSessionDto } from './dto/create-session.dto';

type ValidationJson = {
  vsId?: number;
  disposition?: string; // "passed" | "failed" (as seen)
  tests?: Array<{ tcId: number; result: string }>;
};

type SubmitSummary = {
  verdict: 'pass' | 'fail';
  disposition?: string;
  counts: { passed: number; failed: number; total: number };
  failedTcIds: number[];
};

@Injectable()
export class SessionsService {
  constructor(
    private readonly genService: GenService,
    private readonly validateService: ValidateService,
    private readonly runsService: RunsService,
  ) {}

  async createSession(input: CreateSessionDto) {
    const sessionId = input.sessionId ?? randomUUID();

    const baseRegistration: any = {
      vsId: typeof input.vsId === 'number' ? input.vsId : 0,
      algorithm: input.algorithm,
      mode: input.mode,
      revision: input.revision,
      isSample: Boolean(input.isSample),
      parameterSets: input.parameterSets,
    };

    // ✅ encapDecap 需要 functions，不然 GenVal 可能不出題直接 fail
    if ((input.mode || '').toLowerCase() === 'encapdecap') {
      baseRegistration.functions =
        input.functions?.length
          ? input.functions
          : [
              'encapsulation',
              'decapsulation',
              'encapsulationKeyCheck',
              'decapsulationKeyCheck',
            ];
    }

    const res = await this.genService.generate({
      registrationJson: JSON.stringify(baseRegistration),
      runId: sessionId,
    });

    return {
      sessionId,
      status: 'ready' as const,
      runDir: res.runDir,
      links: this.links(sessionId),
    };
  }

  async submitAnswers(sessionId: string, submittedAnswersRaw: string) {
    // ValidateService will:
    // - ensure run exists
    // - write submittedAnswers.json
    // - run dotnet validate
    // - write validation.json (+ logs)
    const res = await this.validateService.validate(sessionId, submittedAnswersRaw);

    const summary = await this.summarizeValidation(sessionId);

    return {
      sessionId,
      verdict: summary.verdict,
      disposition: summary.disposition,
      counts: summary.counts,
      failedTcIds: summary.failedTcIds,
      links: {
        ...this.links(sessionId),
        validation: `/sessions/${sessionId}/artifacts/validation`,
        stdout: `/sessions/${sessionId}/artifacts/stdout`,
        stderr: `/sessions/${sessionId}/artifacts/stderr`,
      },
      outputs: res.outputs,
    };
  }

  async getStatus(sessionId: string) {
    const runDir = await this.runsService.ensureRunExists(sessionId);

    const has = async (filename: string) => {
      try {
        await access(join(runDir, filename));
        return true;
      } catch {
        return false;
      }
    };

    const hasPrompt = await has('prompt.json');
    const hasSubmittedAnswers = await has('submittedAnswers.json');
    const hasValidation = await has('validation.json');

    let verdict: 'pass' | 'fail' | 'unknown' = 'unknown';
    if (hasValidation) {
      const s = await this.summarizeValidation(sessionId);
      verdict = s.verdict;
    }

    return {
      sessionId,
      hasPrompt,
      hasSubmittedAnswers,
      hasValidation,
      verdict,
      links: this.links(sessionId),
    };
  }

  private links(sessionId: string) {
    return {
      prompt: `/sessions/${sessionId}/artifacts/prompt`,
      submit: `/sessions/${sessionId}/answers`,
      status: `/sessions/${sessionId}/status`,
      artifacts: `/sessions/${sessionId}/artifacts/{name}`,
    };
  }

  private async summarizeValidation(sessionId: string): Promise<SubmitSummary> {
    const runDir = await this.runsService.ensureRunExists(sessionId);
    const validationPath = join(runDir, 'validation.json');

    let v: ValidationJson | undefined;
    try {
      const raw = await readFile(validationPath, 'utf-8');
      v = JSON.parse(raw) as ValidationJson;
    } catch {
      // If validation.json missing or invalid, treat as fail-ish but don’t crash status endpoints
      return {
        verdict: 'fail',
        disposition: 'missing',
        counts: { passed: 0, failed: 0, total: 0 },
        failedTcIds: [],
      };
    }

    const tests = Array.isArray(v.tests) ? v.tests : [];
    const failed = tests.filter((t) => (t?.result ?? '').toLowerCase() !== 'passed');
    const passed = tests.filter((t) => (t?.result ?? '').toLowerCase() === 'passed');

    const disposition = (v.disposition ?? '').toLowerCase();
    const verdict: 'pass' | 'fail' = disposition === 'passed' ? 'pass' : 'fail';

    return {
      verdict,
      disposition: v.disposition,
      counts: { passed: passed.length, failed: failed.length, total: tests.length },
      failedTcIds: failed.map((t) => t.tcId).filter((n) => Number.isFinite(n)),
    };
  }
}