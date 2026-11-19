import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LocationsModule } from './locations/locations.module';
import { validateEnv } from './shared/config/validate-env';
import { DatabaseModule } from './shared/database/database.module';
import { HttpModule } from './shared/http/http.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    DatabaseModule,
    HttpModule,
    LocationsModule,
  ],
})
export class AppModule {}
