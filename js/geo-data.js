(function (global) {
  'use strict';

  function countryCodeToFlag(code) {
    if (!code || typeof code !== 'string') return '';
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(clean)) return '';
    return String.fromCodePoint(
      0x1F1E6 + clean.charCodeAt(0) - 65,
      0x1F1E6 + clean.charCodeAt(1) - 65
    );
  }

  const DEFAULT_NEAREST_MAX_KM = 60;
  const NOMINATIM_THROTTLE_MS = 1100;
  let lastNominatimRequestAt = 0;

  const RAW_CITIES = [
    // Chile (25)
    { name: 'Talca', aliases: ['Talca Chile', 'Maule'], region: 'Maule', country: 'Chile', countryCode: 'CL', code: 'TLC', lat: -35.4264, lng: -71.6554 },
    { name: 'Curicó', aliases: ['Curico'], region: 'Maule', country: 'Chile', countryCode: 'CL', code: 'CUQ', lat: -34.9828, lng: -71.2394 },
    { name: 'Molina', aliases: ['Radal Siete Tazas', 'Siete Tazas'], region: 'Maule', country: 'Chile', countryCode: 'CL', code: 'MOL', lat: -35.1142, lng: -71.2823 },
    { name: 'Linares', aliases: ['Linares Maule'], region: 'Maule', country: 'Chile', countryCode: 'CL', code: 'LIN', lat: -35.8454, lng: -71.5979 },
    { name: 'Constitución', aliases: ['Constitucion'], region: 'Maule', country: 'Chile', countryCode: 'CL', code: 'CTN', lat: -35.3332, lng: -72.4116 },
    { name: 'San Fernando', aliases: ['Colchagua'], region: "O'Higgins", country: 'Chile', countryCode: 'CL', code: 'SFD', lat: -34.5839, lng: -70.9891 },
    { name: 'Santa Cruz', aliases: ['Valle de Colchagua'], region: "O'Higgins", country: 'Chile', countryCode: 'CL', code: 'SCZ', lat: -34.6386, lng: -71.3658 },
    { name: 'Pichilemu', aliases: ['Punta de Lobos'], region: "O'Higgins", country: 'Chile', countryCode: 'CL', code: 'PCL', lat: -34.3854, lng: -72.0049 },
    { name: 'Rancagua', aliases: ['Rancagua Chile'], region: "O'Higgins", country: 'Chile', countryCode: 'CL', code: 'QRC', lat: -34.1708, lng: -70.7444 },
    { name: 'Santiago', aliases: ['Santiago de Chile', 'Stgo'], region: 'Metropolitana', country: 'Chile', countryCode: 'CL', code: 'SCL', lat: -33.4489, lng: -70.6693 },
    { name: 'Aeropuerto SCL', aliases: ['Aeropuerto Arturo Merino Benítez', 'Pudahuel', 'AMB', 'SCL Airport'], region: 'Metropolitana', country: 'Chile', countryCode: 'CL', code: 'SCL', lat: -33.3930, lng: -70.7858, isAirport: true, metroCity: 'Santiago' },
    { name: 'Viña del Mar', aliases: ['Vina del Mar', 'Reñaca'], region: 'Valparaíso', country: 'Chile', countryCode: 'CL', code: 'VNA', lat: -33.0245, lng: -71.5518 },
    { name: 'Valparaíso', aliases: ['Valparaiso', 'Valpo'], region: 'Valparaíso', country: 'Chile', countryCode: 'CL', code: 'VAP', lat: -33.0472, lng: -71.6127 },
    { name: 'Concepción', aliases: ['Concepcion', 'Conce'], region: 'Biobío', country: 'Chile', countryCode: 'CL', code: 'CCP', lat: -36.8201, lng: -73.0444 },
    { name: 'Chillán', aliases: ['Chillan'], region: 'Ñuble', country: 'Chile', countryCode: 'CL', code: 'YAI', lat: -36.6063, lng: -72.1034 },
    { name: 'Temuco', aliases: ['Padre Las Casas'], region: 'La Araucanía', country: 'Chile', countryCode: 'CL', code: 'ZCO', lat: -38.7359, lng: -72.5904 },
    { name: 'Pucón', aliases: ['Pucon', 'Villarrica'], region: 'La Araucanía', country: 'Chile', countryCode: 'CL', code: 'ZPC', lat: -39.2822, lng: -71.9543 },
    { name: 'Valdivia', aliases: ['Niebla', 'Corral'], region: 'Los Ríos', country: 'Chile', countryCode: 'CL', code: 'ZAL', lat: -39.8196, lng: -73.2452 },
    { name: 'Osorno', aliases: ['Osorno Chile'], region: 'Los Lagos', country: 'Chile', countryCode: 'CL', code: 'ZOS', lat: -40.5739, lng: -73.1335 },
    { name: 'Puerto Varas', aliases: ['Lago Llanquihue', 'Frutillar'], region: 'Los Lagos', country: 'Chile', countryCode: 'CL', code: 'PVS', lat: -41.3195, lng: -72.9854 },
    { name: 'Puerto Montt', aliases: ['Tepual'], region: 'Los Lagos', country: 'Chile', countryCode: 'CL', code: 'PMC', lat: -41.4689, lng: -72.9411 },
    { name: 'Castro', aliases: ['Chiloé', 'Chiloe'], region: 'Los Lagos', country: 'Chile', countryCode: 'CL', code: 'WCA', lat: -42.4824, lng: -73.7643 },
    { name: 'Punta Arenas', aliases: ['Magallanes', 'Estrecho de Magallanes'], region: 'Magallanes', country: 'Chile', countryCode: 'CL', code: 'PUQ', lat: -53.1638, lng: -70.9171 },
    { name: 'Puerto Natales', aliases: ['Torres del Paine'], region: 'Magallanes', country: 'Chile', countryCode: 'CL', code: 'PNT', lat: -51.7299, lng: -72.5060 },
    { name: 'La Serena', aliases: ['Coquimbo', 'Valle del Elqui'], region: 'Coquimbo', country: 'Chile', countryCode: 'CL', code: 'LSC', lat: -29.9027, lng: -71.2519 },
    { name: 'Antofagasta', aliases: ['La Portada'], region: 'Antofagasta', country: 'Chile', countryCode: 'CL', code: 'ANF', lat: -23.6509, lng: -70.3975 },
    { name: 'San Pedro de Atacama', aliases: ['Atacama', 'Valle de la Luna'], region: 'Antofagasta', country: 'Chile', countryCode: 'CL', code: 'SPA', lat: -22.9087, lng: -68.1997 },
    { name: 'Iquique', aliases: ['Cavancha'], region: 'Tarapacá', country: 'Chile', countryCode: 'CL', code: 'IQQ', lat: -20.2307, lng: -70.1357 },

    // España & Portugal (18)
    { name: 'Madrid', aliases: ['Madrid Centro', 'Puerta del Sol', 'Retiro'], region: 'Comunidad de Madrid', country: 'España', countryCode: 'ES', code: 'MAD', lat: 40.4168, lng: -3.7038 },
    { name: 'Aeropuerto Barajas', aliases: ['Barajas', 'Adolfo Suárez Madrid-Barajas', 'MAD Airport'], region: 'Comunidad de Madrid', country: 'España', countryCode: 'ES', code: 'MAD', lat: 40.4983, lng: -3.5676, isAirport: true, metroCity: 'Madrid' },
    { name: 'Toledo', aliases: ['Toledo España'], region: 'Castilla-La Mancha', country: 'España', countryCode: 'ES', code: 'TOL', lat: 39.8628, lng: -4.0273 },
    { name: 'Segovia', aliases: ['Acueducto de Segovia'], region: 'Castilla y León', country: 'España', countryCode: 'ES', code: 'SEG', lat: 40.9429, lng: -4.1088 },
    { name: 'Barcelona', aliases: ['BCN', 'Sagrada Familia', 'El Born', 'Cataluña'], region: 'Cataluña', country: 'España', countryCode: 'ES', code: 'BCN', lat: 41.3874, lng: 2.1686 },
    { name: 'Aeropuerto El Prat', aliases: ['El Prat', 'Barcelona-El Prat', 'BCN Airport'], region: 'Cataluña', country: 'España', countryCode: 'ES', code: 'BCN', lat: 41.2974, lng: 2.0833, isAirport: true, metroCity: 'Barcelona' },
    { name: 'Valencia', aliases: ['Ciudad de las Artes'], region: 'Comunidad Valenciana', country: 'España', countryCode: 'ES', code: 'VLC', lat: 39.4699, lng: -0.3763 },
    { name: 'Sevilla', aliases: ['Seville', 'Triana'], region: 'Andalucía', country: 'España', countryCode: 'ES', code: 'SVQ', lat: 37.3891, lng: -5.9845 },
    { name: 'Granada', aliases: ['Alhambra'], region: 'Andalucía', country: 'España', countryCode: 'ES', code: 'GRX', lat: 37.1773, lng: -3.5986 },
    { name: 'Córdoba', aliases: ['Cordoba', 'Mezquita de Córdoba'], region: 'Andalucía', country: 'España', countryCode: 'ES', code: 'ODB', lat: 37.8882, lng: -4.7794 },
    { name: 'Málaga', aliases: ['Malaga', 'Costa del Sol'], region: 'Andalucía', country: 'España', countryCode: 'ES', code: 'AGP', lat: 36.7213, lng: -4.4214 },
    { name: 'Bilbao', aliases: ['Guggenheim Bilbao'], region: 'País Vasco', country: 'España', countryCode: 'ES', code: 'BIO', lat: 43.2630, lng: -2.9350 },
    { name: 'San Sebastián', aliases: ['San Sebastian', 'Donostia'], region: 'País Vasco', country: 'España', countryCode: 'ES', code: 'EAS', lat: 43.3183, lng: -1.9812 },
    { name: 'Zaragoza', aliases: ['Saragossa'], region: 'Aragón', country: 'España', countryCode: 'ES', code: 'ZAZ', lat: 41.6488, lng: -0.8891 },
    { name: 'Palma', aliases: ['Palma de Mallorca', 'Mallorca'], region: 'Islas Baleares', country: 'España', countryCode: 'ES', code: 'PMI', lat: 39.5696, lng: 2.6502 },
    { name: 'Lisboa', aliases: ['Lisbon', 'Alfama', 'Belém'], region: 'Lisboa', country: 'Portugal', countryCode: 'PT', code: 'LIS', lat: 38.7223, lng: -9.1393 },
    { name: 'Sintra', aliases: ['Palacio da Pena'], region: 'Lisboa', country: 'Portugal', countryCode: 'PT', code: 'SNT', lat: 38.8029, lng: -9.3817 },
    { name: 'Oporto', aliases: ['Porto', 'Ribeira'], region: 'Norte', country: 'Portugal', countryCode: 'PT', code: 'OPO', lat: 41.1579, lng: -8.6291 },
    { name: 'Faro', aliases: ['Algarve'], region: 'Algarve', country: 'Portugal', countryCode: 'PT', code: 'FAO', lat: 37.0194, lng: -7.9304 },

    // Francia, Reino Unido, Irlanda & Benelux (17)
    { name: 'París', aliases: ['Paris', 'Torre Eiffel', 'Montmartre', 'Louvre'], region: 'Île-de-France', country: 'Francia', countryCode: 'FR', code: 'PAR', lat: 48.8566, lng: 2.3522 },
    { name: 'Aeropuerto CDG', aliases: ['Charles de Gaulle', 'Roissy', 'CDG Airport'], region: 'Île-de-France', country: 'Francia', countryCode: 'FR', code: 'CDG', lat: 49.0097, lng: 2.5479, isAirport: true, metroCity: 'París' },
    { name: 'Aeropuerto Orly', aliases: ['Orly', 'ORY'], region: 'Île-de-France', country: 'Francia', countryCode: 'FR', code: 'ORY', lat: 48.7262, lng: 2.3652, isAirport: true, metroCity: 'París' },
    { name: 'Lyon', aliases: ['Lyon Francia'], region: 'Auvernia-Ródano-Alpes', country: 'Francia', countryCode: 'FR', code: 'LYS', lat: 45.7640, lng: 4.8357 },
    { name: 'Marsella', aliases: ['Marseille'], region: 'Provenza-Alpes-Costa Azul', country: 'Francia', countryCode: 'FR', code: 'MRS', lat: 43.2965, lng: 5.3698 },
    { name: 'Niza', aliases: ['Nice', 'Costa Azul'], region: 'Provenza-Alpes-Costa Azul', country: 'Francia', countryCode: 'FR', code: 'NCE', lat: 43.7102, lng: 7.2620 },
    { name: 'Burdeos', aliases: ['Bordeaux'], region: 'Nueva Aquitania', country: 'Francia', countryCode: 'FR', code: 'BOD', lat: 44.8378, lng: -0.5792 },
    { name: 'Estrasburgo', aliases: ['Strasbourg'], region: 'Gran Este', country: 'Francia', countryCode: 'FR', code: 'SXB', lat: 48.5734, lng: 7.7521 },
    { name: 'Londres', aliases: ['London', 'Big Ben', 'Westminster'], region: 'Gran Londres', country: 'Reino Unido', countryCode: 'GB', code: 'LON', lat: 51.5072, lng: -0.1276 },
    { name: 'Aeropuerto Heathrow', aliases: ['Heathrow', 'LHR'], region: 'Gran Londres', country: 'Reino Unido', countryCode: 'GB', code: 'LHR', lat: 51.4700, lng: -0.4543, isAirport: true, metroCity: 'Londres' },
    { name: 'Edimburgo', aliases: ['Edinburgh'], region: 'Escocia', country: 'Reino Unido', countryCode: 'GB', code: 'EDI', lat: 55.9533, lng: -3.1883 },
    { name: 'Mánchester', aliases: ['Manchester'], region: 'Noroeste de Inglaterra', country: 'Reino Unido', countryCode: 'GB', code: 'MAN', lat: 53.4808, lng: -2.2426 },
    { name: 'Dublín', aliases: ['Dublin'], region: 'Leinster', country: 'Irlanda', countryCode: 'IE', code: 'DUB', lat: 53.3498, lng: -6.2603 },
    { name: 'Ámsterdam', aliases: ['Amsterdam', 'Schiphol'], region: 'Holanda Septentrional', country: 'Países Bajos', countryCode: 'NL', code: 'AMS', lat: 52.3676, lng: 4.9041 },
    { name: 'Róterdam', aliases: ['Rotterdam'], region: 'Holanda Meridional', country: 'Países Bajos', countryCode: 'NL', code: 'RTM', lat: 51.9244, lng: 4.4777 },
    { name: 'Bruselas', aliases: ['Brussels', 'Bruxelles', 'Brussel'], region: 'Bruselas-Capital', country: 'Bélgica', countryCode: 'BE', code: 'BRU', lat: 50.8503, lng: 4.3517 },
    { name: 'Brujas', aliases: ['Bruges', 'Brugge'], region: 'Flandes Occidental', country: 'Bélgica', countryCode: 'BE', code: 'OST', lat: 51.2093, lng: 3.2247 },
    { name: 'Gante', aliases: ['Ghent', 'Gent'], region: 'Flandes Oriental', country: 'Bélgica', countryCode: 'BE', code: 'GNT', lat: 51.0543, lng: 3.7174 },

    // Italia & Suiza (18)
    { name: 'Roma', aliases: ['Rome', 'Coliseo', 'Trastevere', 'Vaticano'], region: 'Lacio', country: 'Italia', countryCode: 'IT', code: 'ROM', lat: 41.9028, lng: 12.4964 },
    { name: 'Aeropuerto Fiumicino', aliases: ['Fiumicino', 'Leonardo da Vinci', 'FCO'], region: 'Lacio', country: 'Italia', countryCode: 'IT', code: 'FCO', lat: 41.8003, lng: 12.2389, isAirport: true, metroCity: 'Roma' },
    { name: 'Milán', aliases: ['Milan', 'Milano', 'Duomo di Milano'], region: 'Lombardía', country: 'Italia', countryCode: 'IT', code: 'MIL', lat: 45.4642, lng: 9.1900 },
    { name: 'Como', aliases: ['Lago di Como', 'Lago de Como'], region: 'Lombardía', country: 'Italia', countryCode: 'IT', code: 'CMO', lat: 45.8081, lng: 9.0852 },
    { name: 'Venecia', aliases: ['Venice', 'Venezia'], region: 'Véneto', country: 'Italia', countryCode: 'IT', code: 'VCE', lat: 45.4408, lng: 12.3155 },
    { name: 'Verona', aliases: ['Verona Italia'], region: 'Véneto', country: 'Italia', countryCode: 'IT', code: 'VRN', lat: 45.4384, lng: 10.9916 },
    { name: 'Florencia', aliases: ['Florence', 'Firenze'], region: 'Toscana', country: 'Italia', countryCode: 'IT', code: 'FLR', lat: 43.7696, lng: 11.2558 },
    { name: 'Siena', aliases: ['Siena Italia', 'Piazza del Campo'], region: 'Toscana', country: 'Italia', countryCode: 'IT', code: 'SAY', lat: 43.3188, lng: 11.3308 },
    { name: 'Pisa', aliases: ['Torre de Pisa'], region: 'Toscana', country: 'Italia', countryCode: 'IT', code: 'PSA', lat: 43.7228, lng: 10.4017 },
    { name: 'Bolonia', aliases: ['Bologna'], region: 'Emilia-Romaña', country: 'Italia', countryCode: 'IT', code: 'BLQ', lat: 44.4949, lng: 11.3426 },
    { name: 'Nápoles', aliases: ['Naples', 'Napoli'], region: 'Campania', country: 'Italia', countryCode: 'IT', code: 'NAP', lat: 40.8518, lng: 14.2681 },
    { name: 'Sorrento', aliases: ['Costa Amalfitana', 'Amalfi', 'Positano'], region: 'Campania', country: 'Italia', countryCode: 'IT', code: 'RRO', lat: 40.6263, lng: 14.3758 },
    { name: 'Turín', aliases: ['Turin', 'Torino'], region: 'Piamonte', country: 'Italia', countryCode: 'IT', code: 'TRN', lat: 45.0703, lng: 7.6869 },
    { name: 'Palermo', aliases: ['Sicilia'], region: 'Sicilia', country: 'Italia', countryCode: 'IT', code: 'PMO', lat: 38.1157, lng: 13.3615 },
    { name: 'Zúrich', aliases: ['Zurich', 'Zürich'], region: 'Zúrich', country: 'Suiza', countryCode: 'CH', code: 'ZRH', lat: 47.3769, lng: 8.5417 },
    { name: 'Ginebra', aliases: ['Geneva', 'Genève'], region: 'Ginebra', country: 'Suiza', countryCode: 'CH', code: 'GVA', lat: 46.2044, lng: 6.1432 },
    { name: 'Berna', aliases: ['Bern'], region: 'Berna', country: 'Suiza', countryCode: 'CH', code: 'BRN', lat: 46.9480, lng: 7.4474 },
    { name: 'Interlaken', aliases: ['Lauterbrunnen', 'Jungfrau'], region: 'Berna', country: 'Suiza', countryCode: 'CH', code: 'INT', lat: 46.6863, lng: 7.8632 },
    { name: 'Lucerna', aliases: ['Lucerne', 'Luzern'], region: 'Lucerna', country: 'Suiza', countryCode: 'CH', code: 'QLJ', lat: 47.0502, lng: 8.3093 },

    // Alemania, Europa Central & Balcanes (20)
    { name: 'Berlín', aliases: ['Berlin'], region: 'Berlín', country: 'Alemania', countryCode: 'DE', code: 'BER', lat: 52.5200, lng: 13.4050 },
    { name: 'Múnich', aliases: ['Munich', 'München'], region: 'Baviera', country: 'Alemania', countryCode: 'DE', code: 'MUC', lat: 48.1351, lng: 11.5820 },
    { name: 'Fráncfort', aliases: ['Frankfurt', 'Frankfurt am Main'], region: 'Hesse', country: 'Alemania', countryCode: 'DE', code: 'FRA', lat: 50.1109, lng: 8.6821 },
    { name: 'Hamburgo', aliases: ['Hamburg'], region: 'Hamburgo', country: 'Alemania', countryCode: 'DE', code: 'HAM', lat: 53.5511, lng: 9.9937 },
    { name: 'Colonia', aliases: ['Cologne', 'Köln'], region: 'Renania del Norte-Westfalia', country: 'Alemania', countryCode: 'DE', code: 'CGN', lat: 50.9375, lng: 6.9603 },
    { name: 'Düsseldorf', aliases: ['Dusseldorf', 'Duesseldorf'], region: 'Renania del Norte-Westfalia', country: 'Alemania', countryCode: 'DE', code: 'DUS', lat: 51.2277, lng: 6.7735 },
    { name: 'Aeropuerto de Düsseldorf', aliases: ['Düsseldorf Airport', 'Flughafen Düsseldorf', 'Flughafen Dusseldorf', 'DUS Airport'], region: 'Renania del Norte-Westfalia', country: 'Alemania', countryCode: 'DE', code: 'DUS', lat: 51.2895, lng: 6.7668, isAirport: true, metroCity: 'Düsseldorf' },
    { name: 'Dortmund', aliases: ['Dortmund Alemania'], region: 'Renania del Norte-Westfalia', country: 'Alemania', countryCode: 'DE', code: 'DTM', lat: 51.5136, lng: 7.4653 },
    { name: 'Bonn', aliases: ['Bonn Alemania'], region: 'Renania del Norte-Westfalia', country: 'Alemania', countryCode: 'DE', code: 'BNJ', lat: 50.7374, lng: 7.0982 },
    { name: 'Stuttgart', aliases: ['Stuttgart Alemania'], region: 'Baden-Wurtemberg', country: 'Alemania', countryCode: 'DE', code: 'STR', lat: 48.7758, lng: 9.1829 },
    { name: 'Praga', aliases: ['Prague', 'Praha'], region: 'Bohemia', country: 'República Checa', countryCode: 'CZ', code: 'PRG', lat: 50.0755, lng: 14.4378 },
    { name: 'Viena', aliases: ['Vienna', 'Wien'], region: 'Viena', country: 'Austria', countryCode: 'AT', code: 'VIE', lat: 48.2082, lng: 16.3738 },
    { name: 'Salzburgo', aliases: ['Salzburg'], region: 'Salzburgo', country: 'Austria', countryCode: 'AT', code: 'SZG', lat: 47.8095, lng: 13.0550 },
    { name: 'Innsbruck', aliases: ['Tirol'], region: 'Tirol', country: 'Austria', countryCode: 'AT', code: 'INN', lat: 47.2692, lng: 11.4041 },
    { name: 'Budapest', aliases: ['Buda', 'Pest'], region: 'Hungría Central', country: 'Hungría', countryCode: 'HU', code: 'BUD', lat: 47.4979, lng: 19.0402 },
    { name: 'Varsovia', aliases: ['Warsaw', 'Warszawa'], region: 'Mazovia', country: 'Polonia', countryCode: 'PL', code: 'WAW', lat: 52.2297, lng: 21.0122 },
    { name: 'Cracovia', aliases: ['Krakow', 'Kraków'], region: 'Pequeña Polonia', country: 'Polonia', countryCode: 'PL', code: 'KRK', lat: 50.0647, lng: 19.9450 },
    { name: 'Bratislava', aliases: ['Bratislava Eslovaquia'], region: 'Bratislava', country: 'Eslovaquia', countryCode: 'SK', code: 'BTS', lat: 48.1486, lng: 17.1077 },
    { name: 'Liubliana', aliases: ['Ljubljana'], region: 'Eslovenia Central', country: 'Eslovenia', countryCode: 'SI', code: 'LJU', lat: 46.0569, lng: 14.5058 },
    { name: 'Dubrovnik', aliases: ['Ragusa'], region: 'Dalmacia', country: 'Croacia', countryCode: 'HR', code: 'DBV', lat: 42.6507, lng: 18.0944 },
    { name: 'Split', aliases: ['Split Croacia'], region: 'Dalmacia', country: 'Croacia', countryCode: 'HR', code: 'SPU', lat: 43.5081, lng: 16.4402 },

    // Mediterráneo Oriental & Nórdicos (9)
    { name: 'Atenas', aliases: ['Athens', 'Acrópolis'], region: 'Ática', country: 'Grecia', countryCode: 'GR', code: 'ATH', lat: 37.9838, lng: 23.7275 },
    { name: 'Santorini', aliases: ['Thira', 'Oia'], region: 'Egeo Meridional', country: 'Grecia', countryCode: 'GR', code: 'JTR', lat: 36.3932, lng: 25.4615 },
    { name: 'Estambul', aliases: ['Istanbul', 'Constantinopla'], region: 'Mármara', country: 'Turquía', countryCode: 'TR', code: 'IST', lat: 41.0082, lng: 28.9784 },
    { name: 'Copenhague', aliases: ['Copenhagen', 'København', 'Kobenhavn'], region: 'Hovedstaden', country: 'Dinamarca', countryCode: 'DK', code: 'CPH', lat: 55.6761, lng: 12.5683 },
    { name: 'Estocolmo', aliases: ['Stockholm'], region: 'Estocolmo', country: 'Suecia', countryCode: 'SE', code: 'STO', lat: 59.3293, lng: 18.0686 },
    { name: 'Oslo', aliases: ['Oslo Noruega'], region: 'Østlandet', country: 'Noruega', countryCode: 'NO', code: 'OSL', lat: 59.9139, lng: 10.7522 },
    { name: 'Bergen', aliases: ['Fiordos', 'Bergen Noruega'], region: 'Vestland', country: 'Noruega', countryCode: 'NO', code: 'BGO', lat: 60.3913, lng: 5.3221 },
    { name: 'Helsinki', aliases: ['Helsingfors'], region: 'Uusimaa', country: 'Finlandia', countryCode: 'FI', code: 'HEL', lat: 60.1699, lng: 24.9384 },
    { name: 'Reikiavik', aliases: ['Reykjavik', 'Reykjavík'], region: 'Höfuðborgarsvæðið', country: 'Islandia', countryCode: 'IS', code: 'REK', lat: 64.1466, lng: -21.9426 }
  ];

  const CITIES = RAW_CITIES.map((city) => ({
    name: city.name,
    aliases: Array.isArray(city.aliases) ? city.aliases.slice() : [],
    region: city.region,
    country: city.country,
    countryCode: city.countryCode,
    code: city.code,
    flag: countryCodeToFlag(city.countryCode),
    lat: city.lat,
    lng: city.lng,
    isAirport: Boolean(city.isAirport),
    metroCity: city.metroCity || null
  }));

  function buildMetroAliasEntry(placeName, region, country, countryCode, code) {
    return {
      placeName,
      region,
      country,
      countryCode,
      code,
      flag: countryCodeToFlag(countryCode)
    };
  }

  const METRO_ALIASES = (() => {
    const map = {};
    const groups = [
      {
        meta: buildMetroAliasEntry('Santiago', 'Metropolitana', 'Chile', 'CL', 'SCL'),
        keys: [
          'pudahuel',
          'providencia',
          'las condes',
          'vitacura',
          'nunoa',
          'maipu',
          'estacion central',
          'la florida',
          'san miguel',
          'recoleta',
          'independencia',
          'macul',
          'lo barnechea',
          'penalolen',
          'aeropuerto scl',
          'arturo merino benitez',
          'aeropuerto arturo merino benitez'
        ]
      },
      {
        meta: buildMetroAliasEntry('Roma', 'Lacio', 'Italia', 'IT', 'ROM'),
        keys: [
          'ciudad del vaticano',
          'vatican city',
          'vaticano',
          'citta del vaticano',
          'fiumicino',
          'aeropuerto fiumicino',
          'ciampino',
          'trastevere'
        ]
      },
      {
        meta: buildMetroAliasEntry('Barcelona', 'Cataluña', 'España', 'ES', 'BCN'),
        keys: [
          'el prat',
          'el prat de llobregat',
          'aeropuerto el prat',
          "l'hospitalet",
          "l'hospitalet de llobregat",
          'hospitalet de llobregat',
          'badalona',
          'sant adria',
          'sant adria de besos'
        ]
      },
      {
        meta: buildMetroAliasEntry('Madrid', 'Comunidad de Madrid', 'España', 'ES', 'MAD'),
        keys: [
          'barajas',
          'aeropuerto barajas',
          'adolfo suarez madrid-barajas',
          'alcobendas',
          'getafe',
          'leganes'
        ]
      },
      {
        meta: buildMetroAliasEntry('París', 'Île-de-France', 'Francia', 'FR', 'PAR'),
        keys: [
          'roissy',
          'roissy-en-france',
          'aeropuerto cdg',
          'charles de gaulle',
          'orly',
          'aeropuerto orly',
          'boulogne-billancourt',
          'saint-denis',
          'montmartre',
          'neuilly-sur-seine'
        ]
      },
      {
        meta: buildMetroAliasEntry('Londres', 'Gran Londres', 'Reino Unido', 'GB', 'LON'),
        keys: [
          'heathrow',
          'aeropuerto heathrow',
          'gatwick',
          'westminster',
          'camden',
          'greenwich',
          'kensington',
          'city of london',
          'greater london',
          'southwark',
          'lambeth',
          'tower hamlets',
          'islington',
          'hackney',
          'hammersmith',
          'fulham',
          'hammersmith and fulham',
          'wandsworth',
          'brent',
          'ealing',
          'newham',
          'lewisham',
          'hounslow',
          'richmond',
          'richmond upon thames',
          'soho',
          'covent garden',
          'shoreditch',
          'notting hill',
          'paddington',
          'canary wharf',
          'stratford',
          'chelsea',
          'mayfair',
          'bloomsbury',
          'marylebone',
          'south kensington',
          'brixton',
          'wimbledon',
          'stansted',
          'luton'
        ]
      },
      {
        meta: buildMetroAliasEntry('Düsseldorf', 'Renania del Norte-Westfalia', 'Alemania', 'DE', 'DUS'),
        keys: [
          'aeropuerto de dusseldorf',
          'dusseldorf airport',
          'flughafen dusseldorf',
          'lohausen'
        ]
      }
    ];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      for (let j = 0; j < g.keys.length; j++) {
        map[g.keys[j]] = g.meta;
      }
    }
    return map;
  })();

  function normalizeText(value) {
    if (value == null) return '';
    return String(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizePlaceResult(rawPlace) {
    if (rawPlace == null) return null;
    const input =
      typeof rawPlace === 'string'
        ? { placeName: rawPlace }
        : rawPlace;
    if (typeof input !== 'object') return null;

    const rawName = String(input.placeName || input.city || input.name || '').trim();
    let subPlace = String(input.subPlace || '').trim();

    if (!rawName && !subPlace) {
      return Object.assign({}, input, {
        placeName: '',
        subPlace: ''
      });
    }

    const normRaw = normalizeText(rawName);
    const normNoApos = normRaw.replace(/['’]/g, '');
    const metroCandidate = METRO_ALIASES[normRaw] || METRO_ALIASES[normNoApos] || null;

    let placeName = rawName;
    let region = input.region ? String(input.region).trim() : '';
    let country = input.country ? String(input.country).trim() : '';
    let countryCode = input.countryCode ? String(input.countryCode).trim().toUpperCase() : '';
    let code = input.code ? String(input.code).trim().toUpperCase() : '';
    let flag = input.flag ? String(input.flag).trim() : '';

    const inputLat = Number(input.lat);
    const inputLng = Number(input.lng);
    const hasCoords =
      Number.isFinite(inputLat) &&
      Number.isFinite(inputLng) &&
      !(Math.abs(inputLat) < 1e-6 && Math.abs(inputLng) < 1e-6);

    let metroMatch = null;
    if (metroCandidate) {
      if (
        !countryCode ||
        countryCode === metroCandidate.countryCode ||
        (countryCode === 'VA' && metroCandidate.placeName === 'Roma')
      ) {
        metroMatch = metroCandidate;
      } else if (hasCoords) {
        const metroCityCenter = CITIES.find(
          (c) =>
            !c.isAirport &&
            c.countryCode === metroCandidate.countryCode &&
            normalizeText(c.name) === normalizeText(metroCandidate.placeName)
        );
        if (metroCityCenter && distanceKm({ lat: inputLat, lng: inputLng }, metroCityCenter) <= DEFAULT_NEAREST_MAX_KM) {
          metroMatch = metroCandidate;
        }
      }
    }

    if (metroMatch) {
      placeName = metroMatch.placeName;
      if (!subPlace) {
        subPlace = rawName;
      }
      region = metroMatch.region || region;
      country = metroMatch.country;
      countryCode = metroMatch.countryCode;
      code = metroMatch.code;
      flag = metroMatch.flag;
    } else {
      const knownRaw = findCityByName(rawName);
      const known =
        knownRaw && (!countryCode || !knownRaw.countryCode || knownRaw.countryCode === countryCode)
          ? knownRaw
          : null;
      if (known) {
        if (known.isAirport && known.metroCity) {
          const metroCityObj = findCityByName(known.metroCity);
          placeName = metroCityObj ? metroCityObj.name : known.metroCity;
          if (!subPlace) {
            subPlace = rawName;
          }
          region = (metroCityObj && metroCityObj.region) || known.region || region;
          country = (metroCityObj && metroCityObj.country) || known.country || country;
          countryCode = (metroCityObj && metroCityObj.countryCode) || known.countryCode || countryCode;
          code = (metroCityObj && metroCityObj.code) || known.code || code;
          flag = (metroCityObj && metroCityObj.flag) || known.flag || flag;
        } else {
          placeName = known.name;
          region = region || known.region || '';
          country = country || known.country || '';
          countryCode = countryCode || known.countryCode || '';
          code = code || known.code || '';
          flag = flag || known.flag || '';
        }
      }
    }

    if (subPlace && normalizeText(subPlace) === normalizeText(placeName)) {
      subPlace = '';
    }

    if (countryCode) {
      flag = countryCodeToFlag(countryCode) || flag;
    }
    if (!code && placeName) {
      code = normalizeText(placeName).replace(/[^a-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
    }

    return Object.assign({}, input, {
      placeName,
      subPlace,
      region,
      country,
      countryCode,
      code,
      flag
    });
  }

  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function distanceKm(a, b) {
    if (!a || !b) return 0;
    const lat1 = Number(a.lat);
    const lng1 = Number(a.lng);
    const lat2 = Number(b.lat);
    const lng2 = Number(b.lng);
    if (!Number.isFinite(lat1) || !Number.isFinite(lng1) || !Number.isFinite(lat2) || !Number.isFinite(lng2)) {
      return 0;
    }
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);
    const h =
      sinLat * sinLat +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng;
    const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
    return R * c;
  }

  function formatDMS(lat, lng) {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return '';

    const latDir = nLat >= 0 ? 'N' : 'S';
    const lngDir = nLng >= 0 ? 'E' : 'W';

    const absLat = Math.abs(nLat);
    const latDeg = Math.floor(absLat);
    const latMin = Math.floor((absLat - latDeg) * 60);

    const absLng = Math.abs(nLng);
    const lngDeg = Math.floor(absLng);
    const lngMin = Math.floor((absLng - lngDeg) * 60);

    return `${latDeg}°${String(latMin).padStart(2, '0')}'${latDir} · ${lngDeg}°${String(lngMin).padStart(2, '0')}'${lngDir}`;
  }

  function findNearestCity(lat, lng, maxKm = DEFAULT_NEAREST_MAX_KM, options = {}) {
    const rawLimit = maxKm === undefined || maxKm === null || maxKm === '' ? DEFAULT_NEAREST_MAX_KM : Number(maxKm);
    const limitKm = Number.isNaN(rawLimit) ? DEFAULT_NEAREST_MAX_KM : rawLimit;
    const opts = options || {};
    const excludeAirports = opts.excludeAirports !== false;
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;

    let bestCity = null;
    let bestDist = Infinity;
    const target = { lat: nLat, lng: nLng };

    for (let i = 0; i < CITIES.length; i++) {
      const c = CITIES[i];
      if (excludeAirports && c.isAirport) continue;
      const d = distanceKm(target, c);
      if (d < bestDist) {
        bestDist = d;
        bestCity = c;
      }
    }

    if (!bestCity || bestDist > limitKm) return null;
    return {
      city: bestCity,
      distanceKm: Number(bestDist.toFixed(2))
    };
  }

  function searchCities(query, limit) {
    const maxResults = limit === undefined ? 8 : Math.max(1, Number(limit) || 8);
    const q = normalizeText(query);
    if (!q) {
      return CITIES.slice(0, maxResults);
    }

    const scored = [];
    for (let i = 0; i < CITIES.length; i++) {
      const c = CITIES[i];
      const nameNorm = normalizeText(c.name);
      const codeNorm = normalizeText(c.code);
      const regionNorm = normalizeText(c.region);
      const countryNorm = normalizeText(c.country);
      const aliasesNorm = c.aliases.map(normalizeText);

      let score = 0;
      if (nameNorm === q || codeNorm === q || aliasesNorm.includes(q)) {
        score = 100;
      } else if (nameNorm.startsWith(q)) {
        score = 90;
      } else if (aliasesNorm.some((a) => a.startsWith(q))) {
        score = 84;
      } else if (nameNorm.split(' ').some((w) => w.startsWith(q))) {
        score = 75;
      } else if (aliasesNorm.some((a) => a.split(' ').some((w) => w.startsWith(q)))) {
        score = 70;
      } else if (nameNorm.includes(q)) {
        score = 60;
      } else if (aliasesNorm.some((a) => a.includes(q))) {
        score = 52;
      } else if (regionNorm.startsWith(q) || countryNorm.startsWith(q)) {
        score = 40;
      } else if (regionNorm.includes(q) || countryNorm.includes(q)) {
        score = 30;
      }

      if (score > 0) {
        scored.push({ city: c, score, idx: i });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });

    return scored.slice(0, maxResults).map((entry) => entry.city);
  }

  function findCityByName(text) {
    const raw = normalizeText(text);
    if (!raw) return null;

    const candidates = [raw];
    const parts = raw.split(/[,/|()\-]+/).map((p) => p.trim()).filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      if (!candidates.includes(parts[i])) candidates.push(parts[i]);
    }

    for (let k = 0; k < candidates.length; k++) {
      const q = candidates[k];
      for (let i = 0; i < CITIES.length; i++) {
        const c = CITIES[i];
        if (normalizeText(c.name) === q) return c;
        if (normalizeText(c.code) === q) return c;
        for (let j = 0; j < c.aliases.length; j++) {
          if (normalizeText(c.aliases[j]) === q) return c;
        }
      }
    }

    return null;
  }

  function gridCellKey(lat, lng, precision) {
    const dec = precision === undefined ? 2 : Math.max(0, Number(precision) || 0);
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return '';
    const sLat = Number(nLat.toFixed(dec));
    const sLng = Number(nLng.toFixed(dec));
    const cleanLat = Object.is(sLat, -0) ? 0 : sLat;
    const cleanLng = Object.is(sLng, -0) ? 0 : sLng;
    return `${cleanLat.toFixed(dec)},${cleanLng.toFixed(dec)}`;
  }

  function buildFallbackResult(lat, lng) {
    const nearest = findNearestCity(lat, lng, DEFAULT_NEAREST_MAX_KM, { excludeAirports: true });
    if (!nearest) return null;
    const c = nearest.city;
    return {
      placeName: c.name,
      subPlace: '',
      region: c.region,
      country: c.country,
      countryCode: c.countryCode,
      code: c.code,
      flag: c.flag,
      lat,
      lng,
      distanceKm: nearest.distanceKm,
      cacheable: false,
      source: 'local-fallback'
    };
  }

  async function waitForNominatimThrottle(opts) {
    if (opts && opts.skipThrottle === true) return;
    const now = Date.now();
    const elapsed = now - lastNominatimRequestAt;
    if (lastNominatimRequestAt > 0 && elapsed < NOMINATIM_THROTTLE_MS) {
      const waitMs = NOMINATIM_THROTTLE_MS - elapsed;
      lastNominatimRequestAt = now + waitMs;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    } else {
      lastNominatimRequestAt = now;
    }
  }

  async function reverseGeocodeNominatim(lat, lng, fetchFn, opts = {}) {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;

    const fetcher = fetchFn || (typeof fetch === 'function' ? fetch : null);
    if (!fetcher) {
      return buildFallbackResult(nLat, nLng);
    }

    await waitForNominatimThrottle(opts);

    const url =
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
      `&lat=${encodeURIComponent(nLat)}&lon=${encodeURIComponent(nLng)}&zoom=10&addressdetails=1&accept-language=es`;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4500) : null;

    try {
      const response = await fetcher(url, {
        headers: {
          Accept: 'application/json'
        },
        signal: controller ? controller.signal : undefined
      });

      if (!response || !response.ok) {
        return buildFallbackResult(nLat, nLng);
      }

      const data = await response.json();
      const addr = (data && data.address) || {};
      const rawPlaceName =
        addr.city ||
        addr.town ||
        addr.municipality ||
        addr.village ||
        addr.county ||
        addr.state ||
        (data && data.name) ||
        '';

      if (!rawPlaceName) {
        return buildFallbackResult(nLat, nLng);
      }

      const rawSubPlace =
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.tourism ||
        addr.amenity ||
        '';

      const country = addr.country || '';
      const countryCode = addr.country_code ? String(addr.country_code).toUpperCase() : '';
      const region = addr.state || addr.region || addr.province || '';

      const normalized = normalizePlaceResult({
        placeName: rawPlaceName,
        subPlace: rawSubPlace,
        region,
        country,
        countryCode,
        lat: nLat,
        lng: nLng
      });

      const nearest = !normalized.country ? (findNearestCity(nLat, nLng, 35, { excludeAirports: true }) || {}).city : null;
      const finalCountry = normalized.country || (nearest ? nearest.country : '');
      const finalCountryCode = normalized.countryCode || (nearest ? nearest.countryCode : '');
      const finalRegion = normalized.region || (nearest ? nearest.region : '');

      return {
        placeName: normalized.placeName,
        subPlace: normalized.subPlace,
        region: finalRegion,
        country: finalCountry,
        countryCode: finalCountryCode,
        code: normalized.code,
        flag: normalized.flag || countryCodeToFlag(finalCountryCode),
        lat: nLat,
        lng: nLng,
        cacheable: true,
        source: 'nominatim'
      };
    } catch (err) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[ViajeGeo] reverseGeocodeNominatim falló, usando fallback local:', err && err.message ? err.message : err);
      }
      return buildFallbackResult(nLat, nLng);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  async function reverseGeocodeBigDataCloud(lat, lng, fetchFn) {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;

    const fetcher = fetchFn || (typeof fetch === 'function' ? fetch : null);
    if (!fetcher) {
      return buildFallbackResult(nLat, nLng);
    }

    const url =
      `https://api.bigdatacloud.net/data/reverse-geocode-client` +
      `?latitude=${encodeURIComponent(nLat)}&longitude=${encodeURIComponent(nLng)}&localityLanguage=es`;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4500) : null;

    try {
      const response = await fetcher(url, {
        headers: {
          Accept: 'application/json'
        },
        signal: controller ? controller.signal : undefined
      });

      if (!response || !response.ok) {
        return buildFallbackResult(nLat, nLng);
      }

      const data = await response.json();
      const rawCity = (data && (data.city || data.locality || data.principalSubdivision)) || '';
      if (!rawCity) {
        return buildFallbackResult(nLat, nLng);
      }

      const rawSubPlace =
        data && data.locality && data.city && data.locality !== data.city
          ? data.locality
          : '';

      const region = (data && data.principalSubdivision) || '';
      const country = (data && data.countryName) || '';
      const countryCode = data && data.countryCode ? String(data.countryCode).toUpperCase() : '';

      const normalized = normalizePlaceResult({
        placeName: rawCity,
        subPlace: rawSubPlace,
        region,
        country,
        countryCode,
        lat: nLat,
        lng: nLng
      });

      return {
        placeName: normalized.placeName,
        subPlace: normalized.subPlace,
        region: normalized.region,
        country: normalized.country,
        countryCode: normalized.countryCode,
        code: normalized.code,
        flag: normalized.flag || countryCodeToFlag(normalized.countryCode),
        lat: nLat,
        lng: nLng,
        cacheable: true,
        source: 'bigdatacloud'
      };
    } catch (err) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[ViajeGeo] reverseGeocodeBigDataCloud falló, usando fallback local:', err && err.message ? err.message : err);
      }
      return buildFallbackResult(nLat, nLng);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  async function reverseGeocodeOnline(lat, lng, fetchFn, opts = {}) {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;

    const nomResult = await reverseGeocodeNominatim(nLat, nLng, fetchFn, opts);
    if (nomResult && nomResult.source !== 'local-fallback') {
      return nomResult;
    }

    const bdcResult = await reverseGeocodeBigDataCloud(nLat, nLng, fetchFn);
    if (bdcResult && bdcResult.source !== 'local-fallback') {
      return bdcResult;
    }

    return nomResult || bdcResult || buildFallbackResult(nLat, nLng);
  }

  const PRIORITY_COUNTRY_CODES = new Set([
    'CL',
    'AD', 'AL', 'AT', 'BA', 'BE', 'BG', 'BY', 'CH', 'CY', 'CZ',
    'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GB', 'GR', 'HR', 'HU',
    'IE', 'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME',
    'MK', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'RS', 'SE', 'SI',
    'SK', 'SM', 'TR', 'UA', 'VA', 'XK'
  ]);

  function queryMentionsSubPlace(cleanQuery, rawSub, rawName) {
    const qNorm = normalizeText(cleanQuery);
    const subNorm = normalizeText(rawSub);
    const nameNorm = normalizeText(rawName);
    if (!qNorm || !subNorm) return false;
    if (subNorm === nameNorm) return false;
    if (qNorm === nameNorm) return false;
    if (subNorm.includes(qNorm) || qNorm.includes(subNorm)) return true;
    const qWords = qNorm.split(' ').filter((w) => w.length >= 3);
    const subWords = subNorm.split(' ').filter((w) => w.length >= 3);
    return qWords.some((qw) => subWords.some((sw) => sw === qw || sw.startsWith(qw) || qw.startsWith(sw)));
  }

  function scoreOnlineCandidate(item, addr, normalized) {
    let score = 0;
    const cc = String((normalized && normalized.countryCode) || '').toUpperCase();
    if (PRIORITY_COUNTRY_CODES.has(cc)) {
      score += 1000;
    }

    const placeType = String((item && (item.addresstype || item.type)) || '').toLowerCase();
    if (placeType === 'city' || placeType === 'town' || placeType === 'municipality' || placeType === 'administrative') {
      score += 100;
    } else if (placeType === 'village' || placeType === 'hamlet') {
      score += 40;
    } else if (placeType === 'suburb' || placeType === 'neighbourhood' || placeType === 'quarter') {
      score += 10;
    } else if (addr && (addr.city || addr.town || addr.municipality)) {
      score += 100;
    } else if (addr && (addr.village || addr.hamlet)) {
      score += 40;
    }

    const imp = item && item.importance !== undefined ? Number(item.importance) : NaN;
    if (Number.isFinite(imp)) {
      score += imp * 100;
    }
    return score;
  }

  async function searchCitiesOnline(query, limit = 6, fetchFn, opts = {}) {
    const cleanQuery = query == null ? '' : String(query).trim();
    if (!cleanQuery) return [];

    const maxResults = limit === undefined ? 6 : Math.max(1, Number(limit) || 6);
    const fetchLimit = Math.min(20, Math.max(maxResults * 2, 12));
    const fetcher = fetchFn || (typeof fetch === 'function' ? fetch : null);
    if (!fetcher) return [];

    const isDefaultFetch = !fetchFn || (typeof fetch === 'function' && fetchFn === fetch);
    if (opts && opts.skipThrottle === true) {
      // Explicit opt-out
    } else if (isDefaultFetch || (opts && opts.skipThrottle === false)) {
      await waitForNominatimThrottle(opts);
    }

    const url =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&accept-language=es` +
      `&limit=${encodeURIComponent(fetchLimit)}&q=${encodeURIComponent(cleanQuery)}`;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;

    try {
      const response = await fetcher(url, {
        headers: {
          Accept: 'application/json'
        },
        signal: controller ? controller.signal : undefined
      });

      if (!response || !response.ok) return [];
      const data = await response.json();
      if (!Array.isArray(data)) return [];

      const candidates = [];

      for (let i = 0; i < data.length; i++) {
        const item = data[i];
        if (!item) continue;
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        const addr = item.address || {};
        const rawName =
          addr.city ||
          addr.town ||
          addr.municipality ||
          addr.village ||
          addr.hamlet ||
          addr.county ||
          addr.state ||
          item.name ||
          (item.display_name ? String(item.display_name).split(',')[0].trim() : '');
        if (!rawName) continue;

        const extractedSub =
          addr.suburb ||
          addr.neighbourhood ||
          addr.quarter ||
          addr.tourism ||
          addr.amenity ||
          '';
        const rawSub = queryMentionsSubPlace(cleanQuery, extractedSub, rawName) ? extractedSub : '';

        const region = addr.state || addr.region || addr.province || '';
        const country = addr.country || '';
        const countryCode = addr.country_code ? String(addr.country_code).toUpperCase() : '';

        const normalized = normalizePlaceResult({
          placeName: rawName,
          subPlace: rawSub,
          region,
          country,
          countryCode,
          lat,
          lng
        });

        const finalSub = queryMentionsSubPlace(cleanQuery, normalized.subPlace, normalized.placeName)
          ? normalized.subPlace
          : '';

        candidates.push({
          _score: scoreOnlineCandidate(item, addr, normalized),
          _idx: i,
          result: {
            name: normalized.placeName,
            placeName: normalized.placeName,
            subPlace: finalSub,
            region: normalized.region,
            country: normalized.country,
            countryCode: normalized.countryCode,
            code: normalized.code,
            flag: normalized.flag,
            lat,
            lng,
            displayName:
              item.display_name ||
              [normalized.placeName, normalized.region, normalized.country].filter(Boolean).join(', '),
            source: 'online'
          }
        });
      }

      candidates.sort((a, b) => {
        if (b._score !== a._score) return b._score - a._score;
        return a._idx - b._idx;
      });

      const seen = new Set();
      const results = [];
      for (let i = 0; i < candidates.length && results.length < maxResults; i++) {
        const entry = candidates[i].result;
        const dedupKey = `${normalizeText(entry.placeName)}::${entry.countryCode}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        results.push(entry);
      }

      return results;
    } catch (err) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[ViajeGeo] searchCitiesOnline falló:', err && err.message ? err.message : err);
      }
      return [];
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  const api = {
    DEFAULT_NEAREST_MAX_KM,
    CITIES,
    METRO_ALIASES,
    distanceKm,
    formatDMS,
    findNearestCity,
    searchCities,
    searchCitiesOnline,
    findCityByName,
    countryCodeToFlag,
    gridCellKey,
    normalizePlaceResult,
    reverseGeocodeNominatim,
    reverseGeocodeBigDataCloud,
    reverseGeocodeOnline,
    normalizeText
  };

  global.ViajeGeo = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
