import { Controller, Get, NotFoundException, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { readFile, stat } from 'fs/promises';
import { join, resolve } from 'path';
import { ARTIFACT_CATALOG, type ArtifactName } from './artifacts.catalog';

function isArtifactName(name: string): name is ArtifactName {
  return Object.prototype.hasOwnProperty.call(ARTIFACT_CATALOG, name);
}

@Controller('runs/:runId/artifacts')
export class ArtifactsController {
  @Get(':name')
  async getArtifact(
    @Param('runId') runId: string,
    @Param('name') nameRaw: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    if (!isArtifactName(nameRaw)) {
      throw new NotFoundException(`Unknown artifact: ${nameRaw}`);
    }

    const runsDir = process.env.RUNS_DIR;
    if (!runsDir) {
      throw new Error('Missing env: RUNS_DIR');
    }

    const meta = ARTIFACT_CATALOG[nameRaw];
    const runDir = resolve(runsDir, runId);
    const filePath = join(runDir, meta.file);

    // 檔案不存在就 404
    try {
      await stat(filePath);
    } catch {
      throw new NotFoundException(`Artifact not found: ${nameRaw}`);
    }

    const forceDownload = download === '1' || download === 'true';

    if (meta.kind === 'json') {
      const raw = await readFile(filePath, 'utf-8');

      // 下載模式：回傳原始文字，避免 parse 後再 stringify 造成格式差異
      if (forceDownload) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${meta.file}"`);
        return res.status(200).send(raw);
      }

      // 非下載：parse 成 JSON 讓 jq / UI 更好用
      try {
        const parsed = JSON.parse(raw);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.status(200).json(parsed);
      } catch {
        // JSON 壞掉時仍可拿到原文（避免整個炸掉）
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.status(200).send(raw);
      }
    }

    // text/log
    const raw = await readFile(filePath, 'utf-8');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (forceDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${meta.file}"`);
    }
    return res.status(200).send(raw);
  }
}