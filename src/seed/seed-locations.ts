import type { CreateLocation } from '../locations/application/create-location.use-case';
import { DuplicateLocationError } from '../locations/domain/duplicate-detection';
import type { CreateLocationProps } from '../locations/domain/location';

export interface SeedResult {
  created: string[];
  skipped: string[];
}

export async function seedLocations(
  createLocation: CreateLocation,
  samples: readonly CreateLocationProps[],
): Promise<SeedResult> {
  const result: SeedResult = { created: [], skipped: [] };

  for (const sample of samples) {
    try {
      await createLocation.execute(sample);
      result.created.push(sample.name);
    } catch (error) {
      if (!(error instanceof DuplicateLocationError)) throw error;
      result.skipped.push(sample.name);
    }
  }

  return result;
}
