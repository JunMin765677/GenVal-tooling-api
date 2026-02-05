export type ValidationSummary = {
  runId: string;
  status: 'missing' | 'ok';
  algorithm?: string;
  revision?: string;
  passed?: number;
  failed?: number;
  total?: number;
  failedTcIdsSample?: number[]; // 前 N 筆
};

function pushFailed(out: number[], tcId: number, limit: number) {
  if (out.length < limit) out.push(tcId);
}

export function summarizeValidationJson(
  runId: string,
  validation: any,
  sampleLimit = 20,
): ValidationSummary {
  const summary: ValidationSummary = { runId, status: 'ok', failedTcIdsSample: [] };

  summary.algorithm = validation?.algorithm;
  summary.revision = validation?.revision;

  let passed = 0;
  let failed = 0;

  const groups = Array.isArray(validation?.testGroups) ? validation.testGroups : [];
  for (const g of groups) {
    const tests = Array.isArray(g?.tests) ? g.tests : [];
    for (const t of tests) {
      // ACVP validation 常見格式：testPassed boolean；或 result/pass boolean
      const testPassed =
        t?.testPassed ??
        t?.passed ??
        (typeof t?.result === 'string' ? t.result.toLowerCase() === 'passed' : undefined);

      if (testPassed === true) passed++;
      else if (testPassed === false) {
        failed++;
        const tcId = Number(t?.tcId);
        if (Number.isFinite(tcId)) pushFailed(summary.failedTcIdsSample!, tcId, sampleLimit);
      } else {
        // 若格式不含 pass/fail，忽略但不崩
      }
    }
  }

  summary.passed = passed;
  summary.failed = failed;
  summary.total = passed + failed;

  return summary;
}