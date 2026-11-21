import { Injectable } from '@nestjs/common';
import { Clock } from '../../shared/domain/clock';
import { affectsDuplicateCheck } from '../domain/duplicate-detection';
import {
  type Location,
  type LocationChanges,
  LocationNotFoundError,
  StaleLocationVersionError,
} from '../domain/location';
import { DuplicateGuard } from './duplicate-guard';
import { LocationRepository } from './location.repository';

export interface UpdateLocationInput {
  id: string;
  // Versões que o cliente diz conhecer (do If-Match). Lista vazia nunca bate com a atual.
  expectedVersions: readonly number[];
  changes: LocationChanges;
}

@Injectable()
export class UpdateLocation {
  constructor(
    private readonly locations: LocationRepository,
    private readonly clock: Clock,
    private readonly duplicates: DuplicateGuard,
  ) {}

  async execute({ id, expectedVersions, changes }: UpdateLocationInput): Promise<Location> {
    const current = await this.locations.findById(id);

    if (current === null) {
      throw new LocationNotFoundError(id);
    }

    // Confere a versão antes de tudo, até numa edição sem mudança: o cliente editou em cima de dados velhos e precisa saber disso.
    if (!expectedVersions.includes(current.version)) {
      throw new StaleLocationVersionError(id);
    }

    const updated = current.update(changes, this.clock.now());

    // Nada mudou: não é edição, não salva e responde com o local como está.
    if (updated === current) {
      return current;
    }

    // O save só aplica se ninguém salvou outra edição depois da leitura acima.
    const save = async (): Promise<void> => {
      if (!(await this.locations.update(updated, current.version))) {
        throw new StaleLocationVersionError(id);
      }
    };

    if (affectsDuplicateCheck(current, updated)) {
      await this.duplicates.saveUnlessDuplicate(updated, save);
    } else {
      await save();
    }

    return updated;
  }
}
