// src/runs/runs.controller.ts
import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RunsService } from './runs.service';

@Controller('runs')
export class RunsController {
  constructor(private readonly runsService: RunsService) {}

  // =========================================================
  // Fixed routes (MUST be above any :runId routes)
  // =========================================================

  /**
   * Global validation summary across runs.
   * GET /runs/summary/validation
   */
  @Get('summary/validation')
  async getGlobalValidationSummary() {
    return this.runsService.getGlobalValidationSummary();
  }

  // =========================================================
  // Run routes
  // =========================================================

  /**
   * GET /runs/:runId
   */
  @Get(':runId')
  async getRun(@Param('runId') runId: string) {
    return this.runsService.getRun(runId);
  }

  /**
   * Optional: GET /runs/:runId/summary
   * If you don't need it, you can delete this endpoint.
   */
  @Get(':runId/summary')
  async getRunSummary(@Param('runId') runId: string) {
    return this.runsService.getRunSummary(runId);
  }

  /**
   * Per-run validation summary.
   * GET /runs/:runId/summary/validation
   */
  @Get(':runId/summary/validation')
  async getRunValidationSummary(@Param('runId') runId: string) {
    return this.runsService.getRunValidationSummary(runId);
  }

  /**
   * GET /runs/:runId/artifacts/:name
   * Returns JSON (application/json) or text, and supports ?download=1 for attachment.
   */
  @Get(':runId/artifacts/:name')
  async getArtifact(
    @Param('runId') runId: string,
    @Param('name') name: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    return this.runsService.streamArtifact(runId, name, download === '1', res);
  }
}