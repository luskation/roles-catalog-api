import type { CreateLocationProps } from '../locations/domain/location';

// Locais reais do Brasil, com coordenadas aproximadas do ponto de referência de cada um. Cobrem as 10 categorias e os dois ambientes, e estão longe o bastante entre si para nenhum ser duplicata de outro.
export const SAMPLE_LOCATIONS: readonly CreateLocationProps[] = [
  {
    name: 'Parque Ibirapuera',
    description: 'Maior parque urbano de São Paulo, com lagos, museus, ciclovia e muita sombra.',
    category: 'park',
    environment: 'urban',
    coordinates: { lat: -23.5874, lon: -46.6576 },
  },
  {
    name: 'Parque Villa-Lobos',
    description:
      'Parque plano na zona oeste de São Paulo, bom para pedalar, correr e fazer piquenique.',
    category: 'park',
    environment: 'urban',
    coordinates: { lat: -23.5468, lon: -46.7224 },
  },
  {
    name: 'Parque Barigui',
    description: 'Parque com lago e capivaras soltas em Curitiba, com pista de caminhada em volta.',
    category: 'park',
    environment: 'urban',
    coordinates: { lat: -25.4206, lon: -49.3086 },
  },
  {
    name: 'Jardim Botânico do Rio de Janeiro',
    description: 'Aleia de palmeiras imperiais, orquidário e mata atlântica ao pé do Corcovado.',
    category: 'botanical_garden',
    environment: 'urban',
    coordinates: { lat: -22.9674, lon: -43.2245 },
  },
  {
    name: 'Jardim Botânico de Curitiba',
    description:
      'Estufa de vidro e ferro cercada por jardins geométricos, cartão-postal da cidade.',
    category: 'botanical_garden',
    environment: 'urban',
    coordinates: { lat: -25.4428, lon: -49.2386 },
  },
  {
    name: 'Pico da Bandeira',
    description:
      'Terceiro ponto mais alto do Brasil, na Serra do Caparaó. Subida clássica para ver o nascer do sol.',
    category: 'peak',
    environment: 'nature',
    coordinates: { lat: -20.4342, lon: -41.7964 },
  },
  {
    name: 'Pico do Jaraguá',
    description:
      'Ponto mais alto da cidade de São Paulo, com trilhas curtas e vista da metrópole inteira.',
    category: 'peak',
    environment: 'nature',
    coordinates: { lat: -23.4569, lon: -46.7664 },
  },
  {
    name: 'Pedra da Gávea',
    description:
      'Monólito à beira-mar no Rio de Janeiro. Trilha pesada, com trecho de escalada no fim.',
    category: 'peak',
    environment: 'nature',
    coordinates: { lat: -22.9978, lon: -43.2847 },
  },
  {
    name: 'Cataratas do Iguaçu',
    description:
      'Conjunto de quedas na fronteira com a Argentina, com passarelas até a Garganta do Diabo.',
    category: 'waterfall',
    environment: 'nature',
    coordinates: { lat: -25.6953, lon: -54.4367 },
  },
  {
    name: 'Cascata do Caracol',
    description: 'Queda de 131 m em Canela, na serra gaúcha, vista de mirante e de escadaria.',
    category: 'waterfall',
    environment: 'nature',
    coordinates: { lat: -29.3086, lon: -50.8536 },
  },
  {
    name: 'Trilha do Vale do Pati',
    description:
      'Travessia de vários dias na Chapada Diamantina, com pernoite em casas de moradores.',
    category: 'trail',
    environment: 'nature',
    coordinates: { lat: -12.8333, lon: -41.4667 },
  },
  {
    name: 'Trilha do Pico do Itacolomi',
    description:
      'Subida pelo parque estadual em Ouro Preto até a pedra que guiava os bandeirantes.',
    category: 'trail',
    environment: 'nature',
    coordinates: { lat: -20.4294, lon: -43.4825 },
  },
  {
    name: 'Abrigo Rebouças',
    description:
      'Área de camping na parte alta do Parque Nacional do Itatiaia, base para as Agulhas Negras.',
    category: 'camp_site',
    environment: 'nature',
    coordinates: { lat: -22.3858, lon: -44.6744 },
  },
  {
    name: 'Mirante do Pai Inácio',
    description:
      'Morro de topo plano na Chapada Diamantina, famoso pelo pôr do sol sobre os paredões.',
    category: 'viewpoint',
    environment: 'nature',
    coordinates: { lat: -12.4572, lon: -41.4728 },
  },
  {
    name: 'Mirante Dona Marta',
    description:
      'Mirante urbano no Rio com vista do Pão de Açúcar, da Baía de Guanabara e do Cristo.',
    category: 'viewpoint',
    environment: 'urban',
    coordinates: { lat: -22.9469, lon: -43.1956 },
  },
  {
    name: 'Baía do Sancho',
    description:
      'Praia de Fernando de Noronha acessada por escada na fenda do penhasco. Água clara para mergulho.',
    category: 'beach',
    environment: 'nature',
    coordinates: { lat: -3.8547, lon: -32.4428 },
  },
  {
    name: 'Praia de Copacabana',
    description:
      'Praia urbana de 4 km no Rio, com calçadão de ondas em pedra portuguesa e postos de salva-vidas.',
    category: 'beach',
    environment: 'urban',
    coordinates: { lat: -22.9711, lon: -43.1822 },
  },
  {
    name: 'Lagoa da Conceição',
    description: 'Lagoa entre dunas e morros em Florianópolis, boa para remo, vela e kitesurf.',
    category: 'lake',
    environment: 'nature',
    coordinates: { lat: -27.6005, lon: -48.47 },
  },
  {
    name: 'Lagoa Rodrigo de Freitas',
    description:
      'Lagoa no meio da zona sul do Rio, com 7,5 km de ciclovia e pista de corrida em volta.',
    category: 'lake',
    environment: 'urban',
    coordinates: { lat: -22.9733, lon: -43.2128 },
  },
  {
    name: 'Parque Estadual de Vila Velha',
    description:
      'Formações de arenito esculpidas pelo vento nos Campos Gerais do Paraná, com furnas e lagoa.',
    category: 'nature_reserve',
    environment: 'nature',
    coordinates: { lat: -25.2389, lon: -50.0047 },
  },
  {
    name: 'Parque Estadual da Cantareira',
    description:
      'Uma das maiores florestas urbanas do mundo, na zona norte de São Paulo, com trilhas e mirante.',
    category: 'nature_reserve',
    environment: 'urban',
    coordinates: { lat: -23.4442, lon: -46.6347 },
  },
];
