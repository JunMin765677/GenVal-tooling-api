import { Module } from '@nestjs/common';
import { ValidateController } from './validate.controller';
import { ValidateService } from './validate.service';
import { RunsModule } from '../runs/runs.module';

@Module({
  imports: [RunsModule],
  controllers: [ValidateController],
  providers: [ValidateService],
  exports: [ValidateService],
})
export class ValidateModule {}