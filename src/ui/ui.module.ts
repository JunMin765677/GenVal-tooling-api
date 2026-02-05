import { Module } from '@nestjs/common';
import { UiController } from './ui.controller';
import { UiRunsService } from './ui-runs.service';

@Module({
  controllers: [UiController],
  providers: [UiRunsService],
})
export class UiModule {}