import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Collection, Db } from 'mongodb';
import { LocationRepository } from '../application/location.repository';
import type { Location } from '../domain/location';
import { toLocationDocument } from './location-document.mapper';
import { LOCATIONS_COLLECTION, type LocationDocument } from './location.document';

@Injectable()
export class MongoLocationRepository extends LocationRepository implements OnModuleInit {
  private readonly collection: Collection<LocationDocument>;

  constructor(@Inject(Db) db: Db) {
    super();
    this.collection = db.collection<LocationDocument>(LOCATIONS_COLLECTION);
  }

  // Quem é dono da coleção cria os índices no boot. createIndexes não faz nada se o índice já existe.
  async onModuleInit(): Promise<void> {
    await this.collection.createIndexes([
      { key: { location: '2dsphere' }, name: 'location_2dsphere' },
    ]);
  }

  async insert(location: Location): Promise<void> {
    await this.collection.insertOne(toLocationDocument(location));
  }
}
