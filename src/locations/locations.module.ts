import { Module } from '@nestjs/common';
import { Clock, SystemClock } from '../shared/domain/clock';
import { CreateLocation } from './application/create-location.use-case';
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
  ],
})
export class LocationsModule {}
