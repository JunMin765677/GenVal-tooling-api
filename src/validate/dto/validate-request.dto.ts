import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class ValidateRequestDto {
  // 用 runId 讓 server 找到 RUNS_DIR/<runId>/internalProjection.json
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-zA-Z0-9._-]{3,80}$/)
  runId!: string;

  // IUT 端送回的 answers（原始 JSON 字串）
  @IsString()
  @IsNotEmpty()
  submittedAnswersJson!: string;
}