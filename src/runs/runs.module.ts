import { Module } from '@nestjs/common';
import { RunsController } from './runs.controller';
import { RunsService } from './runs.service';
import { ArtifactsController } from './artifacts.controller';

@Module({
  controllers: [RunsController, ArtifactsController],
  providers: [RunsService],
  exports: [RunsService],
})
export class RunsModule {}