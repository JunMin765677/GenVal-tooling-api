// src/sessions/sessions.controller.ts
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { CreateSessionDto } from './dto/create-session.dto';
import { SessionsService } from './sessions.service';
import { RunsService } from '../runs/runs.service';

@Controller('sessions')
export class SessionsController {
  constructor(
    private readonly sessionsService: SessionsService,
    private readonly runsService: RunsService,
  ) {}

  // Create session -> generate prompt.json using GenVal
  @Post()
  async create(@Body() body: CreateSessionDto) {
    return this.sessionsService.createSession(body);
  }

  // Submit answers -> validate using GenVal
  @Post(':sessionId/answers')
  @UseInterceptors(FileInterceptor('submittedAnswers'))
  async submit(
    @Param('sessionId') sessionId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file || !file.buffer) {
      throw new Error('Missing file field: submittedAnswers');
    }
    const raw = file.buffer.toString('utf-8');
    return this.sessionsService.submitAnswers(sessionId, raw);
  }

  // Simple status endpoint for polling
  @Get(':sessionId/status')
  async status(@Param('sessionId') sessionId: string) {
    return this.sessionsService.getStatus(sessionId);
  }

  // Artifact download/viewer (proxy to existing RunsService)
  @Get(':sessionId/artifacts/:name')
  async artifact(
    @Param('sessionId') sessionId: string,
    @Param('name') name: string,
    @Res() res: Response,
  ) {
    // Keep compatibility with your existing artifact naming rules
    // This simply reuses the runs artifact streamer.
    const download = false;
    return this.runsService.streamArtifact(sessionId, name, download, res);
  }
}