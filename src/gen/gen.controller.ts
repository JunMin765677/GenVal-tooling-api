import { Body, Controller, Post } from '@nestjs/common';
import { GenService } from './gen.service';
import { GenRequestDto } from './dto/gen-request.dto';

@Controller('gen')
export class GenController {
  constructor(private readonly genService: GenService) {}

  @Post()
  async generate(@Body() body: GenRequestDto) {
    return this.genService.generate({
      registrationJson: body.registrationJson,
      runId: body.runId,
    });
  }
}