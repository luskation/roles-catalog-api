import { Injectable } from '@nestjs/common';
import { LocationNotFoundError, StaleLocationVersionError } from '../domain/location';
import { LocationRepository } from './location.repository';

export interface DeleteLocationInput {
  id: string;
  // Versões que o cliente diz conhecer (do If-Match). Lista vazia nunca bate com a atual.
  expectedVersions: readonly number[];
}

@Injectable()
export class DeleteLocation {
  constructor(private readonly locations: LocationRepository) {}

  async execute({ id, expectedVersions }: DeleteLocationInput): Promise<void> {
    const current = await this.locations.findById(id);

    if (current === null) {
      throw new LocationNotFoundError(id);
    }

    // Exige a versão atual para ninguém apagar um local que foi editado depois da última leitura.
    if (!expectedVersions.includes(current.version)) {
      throw new StaleLocationVersionError(id);
    }

    // Falha se uma edição ou outra exclusão passou entre a leitura e o delete. Nos dois casos o cliente lê de novo: vê a versão nova ou recebe 404.
    if (!(await this.locations.delete(id, current.version))) {
      throw new StaleLocationVersionError(id);
    }
  }
}
