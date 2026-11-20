import { Body, Controller, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiBody, ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiProblemResponse } from '../../shared/http/api-problem-response';
import { problemTypeFor } from '../../shared/http/problem-details';
import { CreateLocation } from '../application/create-location.use-case';
import { CreateLocationDto } from './create-location.dto';
import {
  type LocationResponse,
  LocationResponseDto,
  toLocationResponse,
} from './location.response';

@ApiTags('locations')
@Controller('locations')
export class LocationsController {
  constructor(private readonly createLocation: CreateLocation) {}

  @Post()
  @ApiOperation({
    operationId: 'createLocation',
    summary: 'Create a location',
    description:
      'Registers a nature-oriented location. It is available right away, with no moderation. ' +
      'The environment must be allowed for the category (e.g. a trail is always nature).',
  })
  @ApiBody({ type: CreateLocationDto })
  @ApiCreatedResponse({
    description: 'Location created.',
    type: LocationResponseDto,
    headers: {
      Location: { description: 'URL of the new location.', schema: { type: 'string' } },
      'X-Request-Id': {
        description: 'Request id, also in error `instance`.',
        schema: { type: 'string' },
      },
    },
  })
  @ApiProblemResponse(HttpStatus.BAD_REQUEST, 'The request contains invalid fields.', {
    errors: [
      { pointer: '/name', detail: 'is required' },
      { pointer: '/description', detail: 'must be between 10 and 280 characters', min: 10 },
    ],
  })
  @ApiProblemResponse(HttpStatus.PAYLOAD_TOO_LARGE, 'Request body must not exceed 10 KB.')
  @ApiProblemResponse(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'Content-Type must be application/json.')
  @ApiProblemResponse(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'A trail must be in a nature environment, not urban.',
    {
      type: problemTypeFor('incompatible-environment'),
      title: 'Incompatible environment',
      category: 'trail',
      environment: 'urban',
      allowedEnvironments: ['nature'],
    },
  )
  @ApiProblemResponse(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred.')
  async create(
    @Body() body: CreateLocationDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LocationResponse> {
    const location = await this.createLocation.execute(body);

    response.location(`/v1/locations/${location.id}`);
    return toLocationResponse(location);
  }
}
