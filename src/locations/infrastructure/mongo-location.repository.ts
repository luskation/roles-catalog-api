import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Collection, Db, type Filter } from 'mongodb';
import {
  type LocationFilter,
  type LocationPage,
  LocationRepository,
  type PageRequest,
} from '../application/location.repository';
import type { Category } from '../domain/category';
import type { Coordinates } from '../domain/coordinates';
import type { Location } from '../domain/location';
import { toLocation, toLocationDocument } from './location-document.mapper';
import { LOCATIONS_COLLECTION, type LocationDocument } from './location.document';

// Folga no raio da consulta. O Mongo e o domínio calculam a distância de jeitos um pouco
// diferentes; com a folga, um local a exatamente 100 m chega como candidato e o domínio decide.
const NEARBY_MARGIN_METERS = 1;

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
      // Busca de duplicados: mesma categoria perto de um ponto (RN-03).
      { key: { category: 1, location: '2dsphere' }, name: 'category_1_location_2dsphere' },
      // Atende a ordem fixa da listagem sem ordenar em memória.
      { key: { createdAt: -1, _id: -1 }, name: 'createdAt_-1__id_-1' },
    ]);
  }

  async insert(location: Location): Promise<void> {
    await this.collection.insertOne(toLocationDocument(location));
  }

  async update(location: Location, expectedVersion: number): Promise<boolean> {
    // O filtro por version faz a checagem e a escrita numa operação atômica só.
    const result = await this.collection.replaceOne(
      { _id: location.id, version: expectedVersion },
      toLocationDocument(location),
    );
    return result.matchedCount === 1;
  }

  async delete(id: string, expectedVersion: number): Promise<boolean> {
    const result = await this.collection.deleteOne({ _id: id, version: expectedVersion });
    return result.deletedCount === 1;
  }

  async findById(id: string): Promise<Location | null> {
    const document = await this.collection.findOne({ _id: id });
    return document === null ? null : toLocation(document);
  }

  async findPage(filter: LocationFilter, { page, limit }: PageRequest): Promise<LocationPage> {
    const query = toQuery(filter);
    const skip = (page - 1) * limit;
    const total = await this.collection.countDocuments(query);

    // Página depois da última: responde vazio sem consultar. Também evita mandar ao Mongo um skip enorme vindo de um page alto.
    if (skip >= total) {
      return { items: [], total };
    }

    const documents = await this.collection
      .find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();

    return { items: documents.map(toLocation), total };
  }

  async findNearby(
    category: Category,
    coordinates: Coordinates,
    radiusMeters: number,
  ): Promise<Location[]> {
    const documents = await this.collection
      .find({
        category,
        location: {
          $nearSphere: {
            $geometry: { type: 'Point', coordinates: [coordinates.lon, coordinates.lat] },
            $maxDistance: radiusMeters + NEARBY_MARGIN_METERS,
          },
        },
      })
      .toArray();

    return documents.map(toLocation);
  }
}

function toQuery({
  category,
  environment,
  nameContains,
}: LocationFilter): Filter<LocationDocument> {
  const query: Filter<LocationDocument> = {};

  if (category !== undefined) query.category = category;
  if (environment !== undefined) query.environment = environment;
  if (nameContains !== undefined) query.nameNormalized = { $regex: escapeRegExp(nameContains) };

  return query;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
