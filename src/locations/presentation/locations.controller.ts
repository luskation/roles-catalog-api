import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  ApiProblemExamplesResponse,
  ApiProblemResponse,
  REQUEST_ID_RESPONSE_HEADER,
} from '../../shared/http/api-problem-response';
import { problemTypeFor } from '../../shared/http/problem-details';
import { RATE_LIMITS, RateLimit } from '../../shared/http/rate-limit';
import { CreateLocation } from '../application/create-location.use-case';
import { DeleteLocation } from '../application/delete-location.use-case';
import { GetLocation } from '../application/get-location.use-case';
import { GetLocationForecast } from '../application/get-location-forecast.use-case';
import { ListLocations } from '../application/list-locations.use-case';
import { UpdateLocation } from '../application/update-location.use-case';
import { CreateLocationDto } from './create-location.dto';
import {
  type ForecastResponse,
  ForecastResponseDto,
  toForecastResponse,
} from './forecast.response';
import { parseIfMatch } from './if-match';
import { ListLocationsQueryDto } from './list-locations.dto';
import { LocationIdParamsDto } from './location-id.params';
import {
  locationETag,
  type LocationListResponse,
  LocationListResponseDto,
  type LocationResponse,
  LocationResponseDto,
  toLocationListResponse,
  toLocationResponse,
} from './location.response';
import { UpdateLocationDto } from './update-location.dto';

const EXAMPLE_ID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';
const IF_MATCH_REQUIRED =
  'The If-Match header is required. Send the ETag from the last read of this location.';

@ApiTags('locations')
// The 405 comes from the exception filter, for any path here called with a method it does not
// have, so it is documented once for every operation.
@ApiProblemResponse(
  HttpStatus.METHOD_NOT_ALLOWED,
  'The path exists, but not with this method. `Allow` lists the methods it accepts.',
  { detail: 'Method PUT is not allowed on this resource.' },
  {
    Allow: {
      description: 'Methods this path accepts.',
      schema: { type: 'string', example: 'GET, HEAD, POST' },
    },
  },
)
@Controller('locations')
export class LocationsController {
  constructor(
    private readonly createLocation: CreateLocation,
    private readonly listLocations: ListLocations,
    private readonly getLocation: GetLocation,
    private readonly updateLocation: UpdateLocation,
    private readonly deleteLocation: DeleteLocation,
    private readonly getLocationForecast: GetLocationForecast,
  ) {}

  @Post()
  @RateLimit(RATE_LIMITS.write)
  @ApiOperation({
    operationId: 'createLocation',
    summary: 'Create a location',
    description:
      'Registers a nature-oriented location. It is available right away, with no moderation. ' +
      'The environment must be allowed for the category (e.g. a trail is always nature). ' +
      'It is rejected as a duplicate if a location of the same category with a similar name ' +
      'exists within `DUPLICATE_RADIUS_METERS` (100 m by default); see docs/duplicate-detection.md.',
  })
  @ApiBody({ type: CreateLocationDto })
  @ApiCreatedResponse({
    description: 'Location created.',
    type: LocationResponseDto,
    headers: {
      Location: { description: 'URL of the new location.', schema: { type: 'string' } },
      ETag: {
        description: 'Version of the new location, usable right away in `If-Match`.',
        schema: { type: 'string', example: '"1"' },
      },
      ...REQUEST_ID_RESPONSE_HEADER,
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
  @ApiProblemResponse(
    HttpStatus.CONFLICT,
    'A similar location of the same category already exists 40 m away.',
    {
      type: problemTypeFor('duplicate-location'),
      title: 'Duplicate location',
      conflictingLocationId: '9a7c1d2e-4b5f-4c3a-8d6e-7f8a9b0c1d2e',
      distanceMeters: 40,
    },
  )
  @ApiProblemResponse(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred.')
  async create(
    @Body() body: CreateLocationDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LocationResponse> {
    const location = await this.createLocation.execute(body);

    response.location(`/v1/locations/${location.id}`);
    response.setHeader('ETag', locationETag(location));
    return toLocationResponse(location);
  }

  @Get()
  @RateLimit(RATE_LIMITS.read)
  @ApiOperation({
    operationId: 'listLocations',
    summary: 'List locations',
    description:
      'Public, paginated list of the catalog, newest first (ties broken by id). ' +
      'Filters combine with AND; `q` matches part of the name, ignoring case, accents and punctuation.',
  })
  @ApiOkResponse({
    description: 'A page of locations. A page past the last one has an empty `data`.',
    type: LocationListResponseDto,
    headers: REQUEST_ID_RESPONSE_HEADER,
  })
  @ApiProblemResponse(HttpStatus.BAD_REQUEST, 'The request contains invalid fields.', {
    errors: [{ parameter: 'limit', detail: 'must be between 1 and 100', max: 100 }],
  })
  @ApiProblemResponse(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred.')
  async list(@Query() query: ListLocationsQueryDto): Promise<LocationListResponse> {
    return toLocationListResponse(await this.listLocations.execute(query));
  }

  @Get(':id')
  @RateLimit(RATE_LIMITS.read)
  @ApiOperation({
    operationId: 'getLocation',
    summary: 'Get a location',
    description:
      'Returns one location. The `ETag` header holds its current version, ' +
      'required in `If-Match` to update or delete it.',
  })
  @ApiOkResponse({
    description: 'The location.',
    type: LocationResponseDto,
    headers: {
      ETag: { description: 'Current version of the location.', schema: { type: 'string' } },
      ...REQUEST_ID_RESPONSE_HEADER,
    },
  })
  @ApiProblemResponse(HttpStatus.BAD_REQUEST, 'The request contains invalid fields.', {
    errors: [{ parameter: 'id', detail: 'must be a valid UUID' }],
  })
  @ApiProblemResponse(
    HttpStatus.NOT_FOUND,
    'Location 3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f was not found.',
  )
  @ApiProblemResponse(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred.')
  async get(
    @Param() { id }: LocationIdParamsDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LocationResponse> {
    const location = await this.getLocation.execute(id);

    response.setHeader('ETag', locationETag(location));
    return toLocationResponse(location);
  }

  @Get(':id/forecast')
  @RateLimit(RATE_LIMITS.forecast)
  @ApiOperation({
    operationId: 'getLocationForecast',
    summary: 'Get the weather forecast for a location',
    description:
      'Daily forecast for the next 7 days at the location, from Open-Meteo: max/min temperature, ' +
      'precipitation, sunrise and sunset, in the time zone of the location. Locations within the ' +
      'same ~1 km cell (coordinates rounded to 2 decimals) share a cached forecast for ' +
      '`WEATHER_CACHE_TTL_SECONDS` (1 h by default). Keep the `attribution` when showing the data. ' +
      'After 5 failed calls in a row to Open-Meteo, the API stops calling it for 30 s and answers ' +
      '503 right away (cached forecasts are still served).',
  })
  @ApiOkResponse({
    description: 'The forecast.',
    type: ForecastResponseDto,
    headers: REQUEST_ID_RESPONSE_HEADER,
  })
  @ApiProblemResponse(HttpStatus.BAD_REQUEST, 'The request contains invalid fields.', {
    errors: [{ parameter: 'id', detail: 'must be a valid UUID' }],
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, `Location ${EXAMPLE_ID} was not found.`)
  @ApiProblemResponse(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred.')
  @ApiProblemResponse(
    HttpStatus.BAD_GATEWAY,
    'The weather provider is unavailable. Try again later.',
  )
  @ApiProblemExamplesResponse(
    HttpStatus.SERVICE_UNAVAILABLE,
    'The weather provider is rate limiting the API, or kept failing and is not being called for a while.',
    {
      providerRateLimited: {
        summary: 'Open-Meteo is rate limiting the API',
        detail: 'The weather provider is receiving too many requests. Try again later.',
        fields: { retryAfterSeconds: 60 },
      },
      circuitOpen: {
        summary: 'Open-Meteo kept failing; calls are paused',
        detail: 'The weather provider is temporarily unavailable. Try again later.',
        fields: { retryAfterSeconds: 30 },
      },
    },
    {
      'Retry-After': {
        description: 'Seconds to wait before trying again.',
        schema: { type: 'integer', example: 60 },
      },
    },
  )
  @ApiProblemResponse(
    HttpStatus.GATEWAY_TIMEOUT,
    'The weather provider did not answer in time. Try again later.',
  )
  async forecast(@Param() { id }: LocationIdParamsDto): Promise<ForecastResponse> {
    return toForecastResponse(await this.getLocationForecast.execute(id));
  }

  @Patch(':id')
  @RateLimit(RATE_LIMITS.write)
  @ApiOperation({
    operationId: 'updateLocation',
    summary: 'Update a location',
    description:
      'Partial update: send only the fields to change; every field except `id` can change, ' +
      'with the same rules as on creation. Requires `If-Match` with the `ETag` from the last read. ' +
      'The duplicate check runs again when the name, category or coordinates change. ' +
      'A location can be edited once per calendar day in America/Sao_Paulo; a second edit ' +
      'on the same day answers 409 with `nextEditAllowedAt` (see docs/edit-limit.md). ' +
      'An update that changes nothing answers 200 with the location as it is and does not count as an edit.',
  })
  @ApiHeader({
    name: 'If-Match',
    required: true,
    description: 'The `ETag` from the last read of this location, e.g. `"1"`.',
    schema: { type: 'string', example: '"1"' },
  })
  @ApiBody({ type: UpdateLocationDto })
  @ApiOkResponse({
    description: 'Location updated, or unchanged when the update changed nothing.',
    type: LocationResponseDto,
    headers: {
      ETag: { description: 'New version of the location.', schema: { type: 'string' } },
      ...REQUEST_ID_RESPONSE_HEADER,
    },
  })
  @ApiProblemResponse(HttpStatus.BAD_REQUEST, 'The request contains invalid fields.', {
    errors: [{ pointer: '', detail: 'must contain at least one field' }],
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, `Location ${EXAMPLE_ID} was not found.`)
  @ApiProblemExamplesResponse(
    HttpStatus.CONFLICT,
    'The update would make it a duplicate, or the location was already edited today.',
    {
      duplicateLocation: {
        summary: 'Duplicate of a nearby location',
        detail: 'A similar location of the same category already exists 40 m away.',
        fields: {
          type: problemTypeFor('duplicate-location'),
          title: 'Duplicate location',
          conflictingLocationId: '9a7c1d2e-4b5f-4c3a-8d6e-7f8a9b0c1d2e',
          distanceMeters: 40,
        },
      },
      dailyEditLimitReached: {
        summary: 'Already edited today',
        detail: `Location ${EXAMPLE_ID} was already edited today (America/Sao_Paulo). The next edit is allowed at 2026-11-21T03:00:00.000Z.`,
        fields: {
          type: problemTypeFor('daily-edit-limit-reached'),
          title: 'Daily edit limit reached',
          nextEditAllowedAt: '2026-11-21T03:00:00.000Z',
        },
      },
    },
  )
  @ApiProblemResponse(
    HttpStatus.PRECONDITION_FAILED,
    `Location ${EXAMPLE_ID} has changed since it was read. Get it again and retry with the new ETag.`,
  )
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
  @ApiProblemResponse(HttpStatus.PRECONDITION_REQUIRED, IF_MATCH_REQUIRED)
  @ApiProblemResponse(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred.')
  async update(
    @Param() { id }: LocationIdParamsDto,
    @Headers('if-match') ifMatch: string | undefined,
    @Body() changes: UpdateLocationDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LocationResponse> {
    // Sem If-Match o servidor não tem como saber em cima de qual versão o cliente editou.
    if (ifMatch === undefined) {
      throw new HttpException(IF_MATCH_REQUIRED, HttpStatus.PRECONDITION_REQUIRED);
    }

    const location = await this.updateLocation.execute({
      id,
      expectedVersions: parseIfMatch(ifMatch),
      changes,
    });

    response.setHeader('ETag', locationETag(location));
    return toLocationResponse(location);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit(RATE_LIMITS.write)
  @ApiOperation({
    operationId: 'deleteLocation',
    summary: 'Delete a location',
    description:
      'Removes the location from the catalog for good (hard delete), e.g. when the place closed. ' +
      'Requires `If-Match` with the `ETag` from the last read, so a location edited since then ' +
      'is not deleted by mistake. There is no daily limit on deletes.',
  })
  @ApiHeader({
    name: 'If-Match',
    required: true,
    description: 'The `ETag` from the last read of this location, e.g. `"1"`.',
    schema: { type: 'string', example: '"1"' },
  })
  @ApiNoContentResponse({
    description: 'Location deleted.',
    headers: REQUEST_ID_RESPONSE_HEADER,
  })
  @ApiProblemResponse(HttpStatus.BAD_REQUEST, 'The request contains invalid fields.', {
    errors: [{ parameter: 'id', detail: 'must be a valid UUID' }],
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, `Location ${EXAMPLE_ID} was not found.`)
  @ApiProblemResponse(
    HttpStatus.PRECONDITION_FAILED,
    `Location ${EXAMPLE_ID} has changed since it was read. Get it again and retry with the new ETag.`,
  )
  @ApiProblemResponse(HttpStatus.PRECONDITION_REQUIRED, IF_MATCH_REQUIRED)
  @ApiProblemResponse(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred.')
  async delete(
    @Param() { id }: LocationIdParamsDto,
    @Headers('if-match') ifMatch: string | undefined,
  ): Promise<void> {
    // Como na edição: sem If-Match não dá para saber se o cliente viu a versão atual.
    if (ifMatch === undefined) {
      throw new HttpException(IF_MATCH_REQUIRED, HttpStatus.PRECONDITION_REQUIRED);
    }

    await this.deleteLocation.execute({ id, expectedVersions: parseIfMatch(ifMatch) });
  }
}
