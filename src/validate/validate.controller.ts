import {
  BadRequestException,
  Controller,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ValidateService } from './validate.service';

@Controller()
export class ValidateController {
  constructor(private readonly validateService: ValidateService) {}

  /**
   * POST /runs/:runId/validate
   * multipart/form-data:
   * - submittedAnswers: file (application/json)
   */
  @Post('runs/:runId/validate')
  @UseInterceptors(
    FileInterceptor('submittedAnswers', {
      limits: {
        // 先放大一點，避免大 JSON 被擋（之後再調）
        fileSize: 50 * 1024 * 1024, // 50MB
      },
    }),
  )
  async validate(
    @Param('runId') runId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file || !file.buffer || file.buffer.length < 2) {
      throw new BadRequestException('Missing submittedAnswers file');
    }
    return this.validateService.validate(runId, file.buffer.toString('utf-8'));
  }
}