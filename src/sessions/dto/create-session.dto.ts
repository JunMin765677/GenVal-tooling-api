// src/sessions/dto/create-session.dto.ts
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ArrayMinSize,
} from 'class-validator';

export class CreateSessionDto {
  @IsString()
  @IsNotEmpty()
  algorithm!: string; // e.g. "ML-KEM"

  @IsString()
  @IsNotEmpty()
  mode!: string; // e.g. "keyGen" | "encapDecap"

  @IsString()
  @IsNotEmpty()
  revision!: string; // e.g. "FIPS203"

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  parameterSets!: string[]; // e.g. ["ML-KEM-512","ML-KEM-768"]

  // Optional: caller-specified sessionId (maps 1:1 to runId)
  @IsOptional()
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]{3,80}$/)
  sessionId?: string;

  @IsOptional()
  isSample?: boolean;

  @IsOptional()
  vsId?: number;

  /**
   * Needed by some modes (notably ML-KEM encapDecap).
   * Example:
   * ["encapsulation","decapsulation","encapsulationKeyCheck","decapsulationKeyCheck"]
   */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  functions?: string[];
}