import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';

export class GenRequestDto {
  // 直接貼 registration.json 的內容（原始 JSON 字串）
  @IsString()
  @IsNotEmpty()
  registrationJson!: string;

  // 可選：由呼叫方指定 runId（方便重跑/對照）
  // 限制成安全檔名字元，避免路徑穿越
  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,80}$/)
  runId?: string;
}