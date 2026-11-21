import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KeyedLock } from '../shared/concurrency/keyed-lock';
import type { Env } from '../shared/config/env.schema';
import { Clock, SystemClock } from '../shared/domain/clock';
import { CreateLocation, DUPLICATE_RADIUS_METERS } from './application/create-location.use-case';
import { GetLocation } from './application/get-location.use-case';
import { ListLocations } from './application/list-locations.use-case';
import { LocationRepository } from './application/location.repository';
import { MongoLocationRepository } from './infrastructure/mongo-location.repository';
import { LocationsController } from './presentation/locations.controller';

@Module({
  controllers: [LocationsController],
  providers: [
    CreateLocation,
    ListLocations,
    GetLocation,
    { provide: LocationRepository, useClass: MongoLocationRepository },
    { provide: Clock, useClass: SystemClock },
    // Uma instância só no módulo.
    KeyedLock,
    {
      provide: DUPLICATE_RADIUS_METERS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): number =>
        config.get('DUPLICATE_RADIUS_METERS', { infer: true }),
    },
  ],
})
export class LocationsModule {}
