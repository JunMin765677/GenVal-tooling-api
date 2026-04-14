import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { GenModule } from './gen/gen.module';
import { RunsModule } from './runs/runs.module';
import { ValidateModule } from './validate/validate.module';
import { UiModule } from './ui/ui.module';
import { SessionsModule } from './sessions/sessions.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // 明確指定：永遠讀專案根目錄的 .env
      envFilePath: '.env',
    }),
    GenModule, RunsModule, ValidateModule, UiModule, SessionsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}