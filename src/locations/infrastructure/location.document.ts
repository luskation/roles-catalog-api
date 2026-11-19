import type { Category, Environment } from '../domain/category';

export const LOCATIONS_COLLECTION = 'locations';

export interface GeoJsonPoint {
  type: 'Point';
  // GeoJSON usa [longitude, latitude], a ordem inversa do { lat, lon } da API.
  coordinates: [number, number];
}

export interface LocationDocument {
  // O próprio UUID do domínio, para não existir um segundo id (ObjectId) para mapear.
  _id: string;
  name: string;
  // Guardado já normalizado para a busca por nome (RN-02) não recalcular em cada documento.
  nameNormalized: string;
  description: string;
  category: Category;
  environment: Environment;
  location: GeoJsonPoint;
  createdAt: Date;
  updatedAt: Date;
  lastEditedAt: Date | null;
  version: number;
}
