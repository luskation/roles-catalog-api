import { FakeWeatherProvider } from '../../../test/support/fake-weather-provider';
import { InMemoryLocationRepository } from '../../../test/support/in-memory-location.repository';
import { WeatherProviderTimeoutError } from '../../weather/domain/weather-errors';
import { Location, LocationNotFoundError } from '../domain/location';
import { GetLocationForecast } from './get-location-forecast.use-case';

const UNKNOWN_ID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';

describe('GetLocationForecast', () => {
  let repository: InMemoryLocationRepository;
  let weather: FakeWeatherProvider;
  let getForecast: GetLocationForecast;
  let location: Location;

  beforeEach(() => {
    repository = new InMemoryLocationRepository();
    weather = new FakeWeatherProvider();
    getForecast = new GetLocationForecast(repository, weather);
    location = Location.create(
      {
        name: 'Parque Ibirapuera',
        description: 'Maior parque urbano de São Paulo, com lagos e ciclovia.',
        category: 'park',
        environment: 'urban',
        coordinates: { lat: -23.5874, lon: -46.6576 },
      },
      new Date('2026-11-19T15:00:00.000Z'),
    );
    repository.saved.push(location);
  });

  it('asks the weather provider for the forecast at the location', async () => {
    const result = await getForecast.execute(location.id);

    expect(weather.requested).toEqual([{ lat: -23.5874, lon: -46.6576 }]);
    expect(result).toEqual({ locationId: location.id, forecast: weather.forecast });
  });

  it('fails with LocationNotFoundError for an unknown id, without calling the provider', async () => {
    await expect(getForecast.execute(UNKNOWN_ID)).rejects.toThrow(
      new LocationNotFoundError(UNKNOWN_ID),
    );
    expect(weather.requested).toEqual([]);
  });

  it('lets provider errors through, for the HTTP layer to translate', async () => {
    weather.failWith(new WeatherProviderTimeoutError());

    await expect(getForecast.execute(location.id)).rejects.toThrow(WeatherProviderTimeoutError);
  });
});
