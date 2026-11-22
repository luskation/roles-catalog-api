import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KeyedLock } from '../shared/concurrency/keyed-lock';
import type { Env } from '../shared/config/env.schema';
import { Clock, SystemClock } from '../shared/domain/clock';
import { WeatherModule } from '../weather/weather.module';
import { CreateLocation } from './application/create-location.use-case';
import { DeleteLocation } from './application/delete-location.use-case';
import { DUPLICATE_RADIUS_METERS, DuplicateGuard } from './application/duplicate-guard';
import { GetLocation } from './application/get-location.use-case';
import { GetLocationForecast } from './application/get-location-forecast.use-case';
import { ListLocations } from './application/list-locations.use-case';
import { LocationRepository } from './application/location.repository';
import { UpdateLocation } from './application/update-location.use-case';
import { MongoLocationRepository } from './infrastructure/mongo-location.repository';
import { LocationsController } from './presentation/locations.controller';

@Module({
  imports: [WeatherModule],
  controllers: [LocationsController],
  providers: [
    CreateLocation,
    ListLocations,
    GetLocation,
    UpdateLocation,
    DeleteLocation,
    GetLocationForecast,
    { provide: LocationRepository, useClass: MongoLocationRepository },
    { provide: Clock, useClass: SystemClock },
    // Uma instância só no módulo.
    KeyedLock,
    DuplicateGuard,
    {
      provide: DUPLICATE_RADIUS_METERS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): number =>
        config.get('DUPLICATE_RADIUS_METERS', { infer: true }),
    },
  ],
})
export class LocationsModule {}
