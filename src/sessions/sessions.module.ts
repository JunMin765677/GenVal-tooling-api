// src/sessions/sessions.module.ts
import { Module } from '@nestjs/common';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { GenModule } from '../gen/gen.module';
import { ValidateModule } from '../validate/validate.module';
import { RunsModule } from '../runs/runs.module';

@Module({
  imports: [GenModule, ValidateModule, RunsModule],
  controllers: [SessionsController],
  providers: [SessionsService],
})
export class SessionsModule {}