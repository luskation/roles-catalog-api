import { Location } from '../domain/location';
import type { LocationDocument } from './location.document';

export function toLocationDocument(location: Location): LocationDocument {
  return {
    _id: location.id,
    name: location.name.value,
    nameNormalized: location.name.normalized(),
    description: location.description,
    category: location.category,
    environment: location.environment,
    location: {
      type: 'Point',
      coordinates: [location.coordinates.lon, location.coordinates.lat],
    },
    createdAt: location.createdAt,
    updatedAt: location.updatedAt,
    lastEditedAt: location.lastEditedAt,
    version: location.version,
  };
}

export function toLocation(document: LocationDocument): Location {
  const [lon, lat] = document.location.coordinates;

  return Location.restore({
    id: document._id,
    name: document.name,
    description: document.description,
    category: document.category,
    environment: document.environment,
    coordinates: { lat, lon },
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    lastEditedAt: document.lastEditedAt,
    version: document.version,
  });
}
