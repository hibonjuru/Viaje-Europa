/* ============================================================================
 * Viaje-Europa · 3D Editorial Globe View Engine (js/globe-view.js)
 * Exposes globalThis.ViajeGlobeView
 *
 * Pure 2D-canvas orthographic 3D Earth engine with:
 * - High-clarity cartographic coastlines (Central Chile, detailed Europe, global)
 * - Progressive viewport-culled graticule (30° global, 5° > 3.5x, 1° > 12x)
 * - Live palette token sync (Diario Editorial, Atlas Nocturno, Atlántico & Terracota)
 * - Dynamic journey binding (0, 1, or 50+ stops incl. round-trips)
 * - C1 elliptical spring-force anti-collision pins with 24/46px hysteresis & curved leaders
 * - Deep 60x zoom, multi-touch pinch-to-zoom, inertial flick momentum, Pick-on-Globe mode
 * - Two-phase cinematic tour with elevated #tour-vehicle SVG medallions (z-index: 26)
 * ========================================================================== */
(function (globalScope) {
  'use strict';

  const MIN_ZOOM = 0.72;
  const MAX_ZOOM = 60.0;
  const DEG_TO_RAD = Math.PI / 180;
  const RAD_TO_DEG = 180 / Math.PI;
  const EARTH_RADIUS_KM = 6371;

  // =========================================================================
  // ENRICHED CARTOGRAPHIC CONTINENTS ([lng, lat] polygons)
  // =========================================================================
  const CONTINENTS = [
    // South America (high-clarity Central Chile coast: Chiloé -> Constitución -> Valparaíso -> Arica)
    [
      [-81.1, 8.9], [-79.5, 9.1], [-77.4, 8.6], [-75.5, 10.5], [-72.0, 12.2],
      [-69.8, 11.5], [-66.5, 10.6], [-62.0, 10.7], [-58.2, 6.8], [-54.0, 5.7],
      [-50.2, 1.8], [-48.4, -0.8], [-44.2, -2.5], [-38.5, -3.7], [-35.1, -5.8],
      [-34.8, -8.1], [-38.5, -13.0], [-39.1, -17.8], [-41.0, -22.0], [-43.2, -23.0],
      [-48.5, -26.9], [-49.8, -29.3], [-52.3, -32.2], [-53.4, -33.8], [-55.0, -34.9],
      [-58.1, -34.6], [-56.8, -36.3], [-57.5, -38.0], [-62.1, -38.9], [-64.9, -41.0],
      [-65.0, -42.8], [-67.4, -45.9], [-66.0, -47.7], [-68.9, -50.2], [-68.4, -52.4],
      [-66.5, -54.8], [-69.2, -55.3], [-73.5, -53.8], [-75.2, -51.5], [-74.8, -48.5],
      [-74.3, -46.2], [-73.9, -43.8], [-73.7, -41.5], [-73.45, -39.85], [-73.55, -38.30],
      [-73.62, -37.25], [-73.18, -36.75], [-72.80, -36.13], [-72.58, -35.80], [-72.42, -35.33],
      [-72.18, -34.93], [-72.02, -34.39], [-71.85, -33.95], [-71.63, -33.59], [-71.66, -33.04],
      [-71.46, -32.51], [-71.52, -31.91], [-71.50, -30.25], [-71.28, -29.90], [-70.83, -27.06],
      [-70.40, -23.65], [-70.15, -20.22], [-70.33, -18.48], [-72.9, -16.6], [-76.2, -13.9],
      [-77.2, -12.0], [-79.1, -8.1], [-81.3, -4.7], [-80.0, -2.5], [-81.0, -1.0],
      [-78.9, 1.8], [-77.4, 5.2], [-78.2, 7.6], [-81.1, 8.9]
    ],
    // Chiloé Island (Chile)
    [
      [-74.15, -41.85], [-73.52, -41.82], [-73.58, -42.68], [-73.72, -43.35],
      [-74.22, -43.32], [-74.15, -41.85]
    ],
    // Tierra del Fuego
    [
      [-70.2, -52.8], [-68.4, -52.7], [-65.3, -54.7], [-67.8, -55.1],
      [-71.1, -54.5], [-70.2, -52.8]
    ],
    // Continental Europe (detailed Iberia, France, Italy boot, Adriatic, Greece, Scandinavia, Baltics)
    [
      [-5.35, 36.14], [-6.29, 36.53], [-8.99, 37.02], [-9.30, 38.72], [-8.70, 41.15],
      [-9.29, 42.90], [-8.40, 43.37], [-5.80, 43.55], [-3.80, 43.46], [-1.98, 43.32],
      [-1.56, 43.48], [-1.25, 44.65], [-1.18, 46.16], [-2.55, 47.45], [-4.75, 48.38],
      [-2.00, 48.65], [-1.62, 49.64], [0.10, 49.49], [1.85, 50.95], [2.92, 51.23],
      [4.10, 51.98], [4.75, 52.96], [6.90, 53.50], [8.60, 53.90], [8.45, 55.47],
      [8.20, 57.05], [10.59, 57.73], [10.21, 56.16], [10.13, 54.32], [10.80, 54.00],
      [12.10, 54.15], [14.30, 53.95], [18.65, 54.35], [20.45, 54.71], [21.10, 55.70],
      [22.60, 57.75], [24.10, 56.95], [24.45, 58.40], [24.75, 59.44], [28.10, 59.45],
      [30.30, 59.95], [28.60, 60.70], [24.94, 60.17], [22.26, 60.45], [21.40, 61.60],
      [21.60, 63.10], [25.47, 65.01], [24.15, 65.80], [22.15, 65.58], [20.26, 63.82],
      [17.90, 62.60], [18.07, 59.33], [16.50, 57.20], [15.60, 56.15], [13.00, 55.60],
      [11.97, 57.71], [10.75, 59.91], [8.00, 58.14], [5.73, 58.97], [5.32, 60.39],
      [5.10, 61.80], [10.39, 63.43], [12.50, 65.90], [14.40, 67.28], [18.96, 69.65],
      [25.78, 71.17], [30.05, 69.73], [33.10, 69.00], [40.80, 67.50], [35.20, 64.50],
      [40.50, 64.55], [44.20, 66.20], [50.00, 67.50], [58.00, 68.50], [56.00, 58.00],
      [48.00, 50.00], [40.50, 47.20], [38.90, 47.10], [36.60, 45.30], [34.00, 44.40],
      [32.50, 46.10], [30.70, 46.48], [28.65, 44.17], [27.91, 43.21], [29.00, 41.05],
      [26.20, 40.05], [25.80, 40.85], [22.94, 40.64], [24.00, 39.90], [23.73, 37.98],
      [22.50, 36.45], [21.70, 37.10], [21.70, 38.25], [20.75, 39.00], [20.00, 39.65],
      [19.45, 41.32], [18.10, 42.65], [16.44, 43.51], [14.44, 45.33], [13.78, 45.65],
      [12.32, 45.44], [12.57, 44.06], [13.52, 43.62], [16.18, 41.88], [16.87, 41.12],
      [18.36, 39.80], [17.23, 40.47], [16.50, 39.50], [17.10, 38.90], [15.65, 38.11],
      [15.85, 38.80], [14.76, 40.68], [14.27, 40.85], [12.28, 41.73], [10.31, 43.55],
      [8.93, 44.41], [7.26, 43.70], [5.37, 43.30], [3.03, 42.70], [3.20, 41.95],
      [2.18, 41.38], [0.80, 40.70], [-0.32, 39.46], [-0.48, 38.34], [-0.99, 37.60],
      [-2.46, 36.84], [-4.42, 36.72], [-5.35, 36.14]
    ],
    // Great Britain
    [
      [-5.70, 50.08], [-4.50, 50.35], [-2.00, 50.65], [1.35, 51.12], [1.75, 52.50],
      [0.10, 53.05], [-0.40, 54.45], [-1.50, 55.60], [-2.10, 57.70], [-3.10, 58.65],
      [-5.05, 58.62], [-6.35, 57.40], [-5.60, 55.40], [-4.90, 54.85], [-3.10, 53.40],
      [-4.65, 53.25], [-5.25, 51.85], [-3.20, 51.45], [-5.05, 51.15], [-5.70, 50.08]
    ],
    // Ireland
    [
      [-9.80, 51.50], [-10.35, 52.15], [-9.10, 53.25], [-10.05, 54.15], [-8.40, 54.65],
      [-7.40, 55.25], [-5.90, 54.65], [-6.15, 53.35], [-6.35, 52.20], [-8.45, 51.85],
      [-9.80, 51.50]
    ],
    // Iceland
    [
      [-24.2, 65.5], [-22.3, 66.4], [-18.2, 66.2], [-14.2, 65.9], [-13.5, 65.0],
      [-15.2, 64.0], [-20.4, 63.5], [-22.7, 63.9], [-21.9, 64.3], [-24.2, 65.5]
    ],
    // Sicily
    [
      [12.43, 37.80], [13.36, 38.12], [15.55, 38.19], [15.29, 37.07],
      [14.25, 36.75], [13.58, 37.31], [12.43, 37.80]
    ],
    // Sardinia
    [
      [8.20, 41.15], [9.60, 41.20], [9.72, 39.15], [8.38, 39.05], [8.20, 41.15]
    ],
    // Corsica
    [
      [8.60, 42.55], [9.38, 43.00], [9.40, 41.40], [8.80, 41.60], [8.60, 42.55]
    ],
    // Mallorca (Balearic Islands)
    [
      [2.38, 39.62], [3.22, 39.92], [3.38, 39.42], [2.78, 39.32], [2.38, 39.62]
    ],
    // Crete
    [
      [23.52, 35.58], [26.32, 35.30], [26.20, 35.02], [23.55, 35.22], [23.52, 35.58]
    ],
    // North America & Central America
    [
      [-168.0, 65.6], [-164.0, 68.8], [-156.5, 71.3], [-141.0, 69.8], [-129.0, 70.1],
      [-115.0, 69.0], [-95.0, 69.0], [-82.0, 66.5], [-79.0, 62.5], [-92.0, 62.5],
      [-94.5, 58.8], [-82.5, 55.2], [-79.5, 51.5], [-78.5, 55.0], [-77.5, 62.4],
      [-65.0, 60.2], [-55.6, 52.2], [-60.0, 46.5], [-66.0, 45.0], [-70.2, 43.6],
      [-70.0, 41.8], [-74.0, 40.6], [-75.5, 35.3], [-80.2, 32.1], [-80.2, 25.8],
      [-81.8, 24.6], [-82.8, 28.0], [-85.5, 30.1], [-90.0, 29.1], [-97.2, 26.0],
      [-96.1, 19.2], [-90.5, 21.2], [-86.8, 21.2], [-88.2, 15.8], [-83.5, 14.5],
      [-83.0, 10.0], [-79.5, 9.0], [-77.4, 8.6], [-79.5, 8.9], [-83.0, 8.4],
      [-85.8, 10.9], [-92.2, 14.5], [-96.5, 15.7], [-105.2, 20.5], [-108.0, 24.8],
      [-112.5, 29.5], [-114.8, 31.6], [-110.0, 22.9], [-115.2, 27.8], [-117.1, 32.5],
      [-122.4, 37.8], [-124.3, 40.5], [-124.6, 48.3], [-131.0, 54.5], [-139.0, 59.5],
      [-149.9, 61.2], [-161.5, 55.2], [-165.0, 59.5], [-166.0, 63.5], [-168.0, 65.6]
    ],
    // Cuba
    [
      [-84.9, 21.9], [-82.3, 23.1], [-77.7, 21.4], [-74.1, 20.2], [-77.7, 19.8],
      [-81.8, 22.1], [-84.9, 21.9]
    ],
    // Hispaniola
    [
      [-74.4, 18.5], [-72.2, 19.9], [-68.4, 18.6], [-69.9, 18.4], [-71.8, 18.0],
      [-74.4, 18.5]
    ],
    // Greenland
    [
      [-51.8, 60.0], [-43.8, 59.8], [-39.0, 65.5], [-21.5, 70.5], [-18.5, 76.5],
      [-12.5, 81.4], [-34.0, 83.6], [-54.0, 82.2], [-71.0, 77.5], [-56.0, 73.0],
      [-53.5, 67.5], [-51.8, 60.0]
    ],
    // Africa
    [
      [-17.5, 14.7], [-16.2, 20.8], [-13.2, 27.6], [-5.9, 35.8], [3.0, 36.8],
      [10.2, 37.2], [11.1, 33.2], [15.1, 32.3], [20.1, 32.1], [25.2, 31.5],
      [32.4, 31.2], [33.8, 27.9], [37.2, 22.0], [40.1, 15.6], [43.4, 12.6],
      [45.0, 10.5], [51.3, 11.9], [48.2, 5.1], [41.5, -1.6], [39.7, -4.1],
      [40.6, -10.5], [40.5, -15.0], [34.8, -19.8], [35.4, -24.1], [32.6, -26.0],
      [31.0, -29.8], [27.9, -33.0], [22.0, -34.2], [18.4, -34.4], [15.1, -26.6],
      [14.4, -22.9], [11.8, -17.2], [13.2, -8.8], [12.3, -5.8], [9.4, 0.4],
      [9.7, 4.0], [3.4, 6.4], [-2.0, 5.0], [-7.7, 4.4], [-13.2, 8.5],
      [-16.5, 12.3], [-17.5, 14.7]
    ],
    // Madagascar
    [
      [49.3, -12.0], [50.4, -15.4], [47.5, -24.9], [44.0, -25.2], [43.3, -22.0],
      [44.5, -16.6], [49.3, -12.0]
    ],
    // Asia (Anatolia -> Levant -> Arabia -> India -> SE Asia -> China -> Korea -> Kamchatka -> Siberia -> Caspian/Black Sea)
    [
      [26.2, 39.5], [29.0, 41.05], [36.0, 41.9], [41.6, 41.6], [41.8, 43.4],
      [47.5, 45.2], [53.2, 45.4], [52.8, 40.0], [54.0, 36.8], [49.0, 37.5],
      [48.0, 47.0], [56.0, 58.0], [58.0, 68.5], [68.5, 71.0], [74.0, 72.8],
      [104.2, 77.7], [136.0, 71.5], [162.0, 69.5], [179.0, 66.2], [163.0, 60.0],
      [156.7, 50.9], [161.0, 56.0], [156.0, 59.5], [142.0, 59.3], [141.4, 53.0],
      [135.2, 43.8], [130.8, 42.3], [129.0, 35.1], [126.4, 34.8], [126.7, 37.5],
      [124.2, 39.8], [121.6, 38.9], [117.7, 39.0], [122.4, 37.4], [120.5, 35.8],
      [121.9, 31.2], [120.6, 27.8], [114.2, 22.3], [108.5, 21.5], [109.2, 12.2],
      [105.0, 8.6], [100.5, 13.5], [103.8, 1.3], [98.5, 7.8], [97.5, 16.5],
      [92.0, 21.0], [88.2, 21.8], [80.2, 13.1], [77.5, 8.1], [72.8, 19.0],
      [68.8, 23.0], [67.0, 24.8], [61.5, 25.2], [56.3, 27.1], [52.0, 27.6],
      [48.5, 29.9], [51.5, 25.2], [56.4, 25.6], [59.8, 22.5], [53.2, 16.8],
      [45.0, 12.8], [43.4, 12.6], [42.0, 17.5], [39.1, 21.5], [34.8, 29.5],
      [32.5, 30.0], [34.3, 31.5], [35.5, 33.9], [35.9, 36.6], [30.7, 36.8],
      [27.2, 37.0], [26.2, 39.5]
    ],
    // Japan (Honshu + Kyushu + Shikoku + Hokkaido generalized)
    [
      [130.3, 31.4], [132.5, 33.0], [135.5, 34.4], [138.8, 34.7], [140.9, 35.7],
      [141.6, 38.3], [141.4, 41.3], [145.6, 43.3], [141.9, 45.5], [139.9, 42.2],
      [140.2, 40.5], [138.9, 37.9], [136.5, 36.9], [132.7, 35.4], [129.9, 33.3],
      [130.3, 31.4]
    ],
    // Sri Lanka
    [
      [79.8, 9.6], [81.8, 7.6], [80.6, 6.0], [79.8, 7.2], [79.8, 9.6]
    ],
    // Sumatra
    [
      [95.3, 5.5], [99.5, 3.6], [104.5, -1.6], [105.9, -5.8], [102.2, -4.1],
      [97.8, 1.5], [95.3, 5.5]
    ],
    // Java
    [
      [105.4, -6.1], [114.4, -7.8], [114.2, -8.7], [106.5, -7.3], [105.4, -6.1]
    ],
    // Borneo
    [
      [109.1, 1.6], [117.5, 6.8], [118.9, 4.4], [116.2, -3.7], [110.2, -3.0],
      [109.1, 1.6]
    ],
    // Philippines (Luzon + Mindanao simplified)
    [
      [120.2, 18.5], [122.4, 17.5], [124.1, 13.0], [122.6, 13.4], [119.9, 15.2], [120.2, 18.5]
    ],
    [
      [124.8, 9.8], [126.5, 7.2], [125.4, 5.6], [122.0, 6.9], [123.5, 8.6], [124.8, 9.8]
    ],
    // Australia
    [
      [113.6, -22.2], [119.5, -19.8], [122.2, -17.9], [129.0, -14.8], [131.0, -12.4],
      [136.8, -12.3], [136.0, -15.2], [140.8, -17.5], [142.5, -10.7], [145.6, -16.8],
      [150.5, -22.5], [153.6, -28.2], [151.2, -33.9], [149.9, -37.5], [144.9, -38.4],
      [138.5, -35.0], [135.8, -34.7], [129.0, -31.7], [121.9, -33.9], [115.1, -34.4],
      [115.8, -31.9], [113.6, -22.2]
    ],
    // Tasmania
    [
      [144.7, -40.8], [148.3, -40.9], [147.8, -43.3], [145.2, -42.5], [144.7, -40.8]
    ],
    // New Zealand (North Island + South Island)
    [
      [172.7, -34.4], [178.5, -37.7], [175.3, -41.5], [173.8, -39.1], [174.7, -36.8],
      [172.7, -34.4]
    ],
    [
      [174.2, -41.3], [172.8, -43.7], [168.4, -46.6], [166.5, -45.8], [170.5, -42.5],
      [174.2, -41.3]
    ]
  ];

  // Warm city night-lights [lng, lat, weight]
  const NIGHT_LIGHTS = [
    // South America (Chile + neighbors)
    [-70.65, -33.45, 1.45], [-71.62, -33.04, 0.95], [-71.65, -35.43, 0.85], [-71.24, -34.98, 0.70],
    [-73.05, -36.82, 0.90], [-70.15, -20.22, 0.65], [-58.38, -34.60, 1.55], [-56.16, -34.90, 0.85],
    [-46.63, -23.55, 1.65], [-43.17, -22.91, 1.35], [-77.04, -12.05, 1.15], [-74.07, 4.71, 1.15],
    // Europe (detailed corridor)
    [-3.70, 40.42, 1.55], [2.17, 41.39, 1.55], [-0.38, 39.47, 1.05], [-5.98, 37.39, 1.00],
    [-9.14, 38.72, 1.15], [-8.63, 41.15, 0.90], [2.35, 48.86, 1.80], [4.83, 45.76, 1.10],
    [5.37, 43.30, 1.15], [-0.12, 51.51, 1.80], [-2.24, 53.48, 1.30], [-6.26, 53.35, 0.95],
    [4.35, 50.85, 1.30], [4.90, 52.37, 1.40], [6.96, 50.94, 1.35], [13.40, 52.52, 1.45],
    [11.58, 48.14, 1.25], [8.54, 47.37, 1.10], [9.19, 45.46, 1.45], [12.50, 41.90, 1.55],
    [14.27, 40.85, 1.15], [16.37, 48.21, 1.25], [14.44, 50.08, 1.10], [21.01, 52.23, 1.15],
    [18.07, 59.33, 1.05], [12.57, 55.68, 1.00], [23.73, 37.98, 1.15], [28.98, 41.01, 1.50],
    // North America & Asia
    [-74.01, 40.71, 1.75], [-87.63, 41.88, 1.45], [-118.24, 34.05, 1.55], [-122.42, 37.77, 1.25],
    [-99.13, 19.43, 1.50], [139.69, 35.69, 1.75], [126.98, 37.57, 1.50], [121.47, 31.23, 1.65],
    [114.17, 22.32, 1.55], [103.82, 1.35, 1.30], [72.88, 19.08, 1.55], [55.27, 25.20, 1.35],
    [151.21, -33.87, 1.20]
  ];

  // Deterministic celestial starfield for dark palettes
  const STARS = Array.from({ length: 185 }, (_, i) => ({
    x: ((i * 73.13) % 100) / 100,
    y: ((i * 41.77) % 100) / 100,
    r: i % 4 === 0 ? 1.25 : 0.75,
    a: 0.18 + ((i * 19) % 55) / 100
  }));

  // =========================================================================
  // EDITORIAL TRANSPORT SVG MEDALLION ICONS (car, bus, train, flight, local)
  // =========================================================================
  const VEHICLE_ICONS = {
    car: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h18v-3l-2.5-4.5a2 2 0 0 0-1.7-1H7.2a2 2 0 0 0-1.7 1L3 11v3z"/><path d="M5 14v2.5M19 14v2.5"/><circle cx="7" cy="16.5" r="2"/><circle cx="17" cy="16.5" r="2"/></svg>`,
    bus: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="10" rx="2.5"/><path d="M3 11h18M8 6v5M13 6v5"/><circle cx="7.5" cy="17.5" r="1.75"/><circle cx="16.5" cy="17.5" r="1.75"/></svg>`,
    train: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15h18l-2.4-6.4A2.5 2.5 0 0 0 16.3 7H5a2 2 0 0 0-2 2v6z"/><path d="M3 11.5h16.5M2 18.5h20"/><circle cx="7" cy="16.5" r="1.2"/><circle cx="15" cy="16.5" r="1.2"/></svg>`,
    flight: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>`,
    local: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12.5" cy="4.5" r="1.8"/><path d="m8.8 20 2.2-6 3.5 2.4V20"/><path d="M7.4 13.5 10 9.6l3.4.5 2.4 2.8H18"/></svg>`
  };

  const MODE_LABELS = {
    car: 'Auto',
    bus: 'Bus',
    train: 'Tren',
    flight: 'Avión',
    local: 'Tramo local'
  };

  const DEFAULT_TOKENS = {
    '--globe-ocean-1': '#3b6d9c',
    '--globe-ocean-2': '#244b73',
    '--globe-ocean-3': '#15304d',
    '--globe-land': '#dcd3bd',
    '--globe-coast': 'rgba(22, 34, 52, 0.36)',
    '--globe-halo': 'rgba(59, 109, 156, 0.26)',
    '--route-car': '#2c7c63',
    '--route-bus': '#96682c',
    '--route-train': '#2c6e8f',
    '--route-flight': '#b8683a',
    '--route-local': '#2c7c63',
    '--route-road': '#2c7c63',
    '--accent': '#b8683a',
    '--ink-primary': '#162234',
    '--surface-solid': '#f7f3eb'
  };

  // =========================================================================
  // PURE MATH & FORMATTING HELPERS
  // =========================================================================
  function toRad(deg) { return deg * DEG_TO_RAD; }
  function toDeg(rad) { return rad * RAD_TO_DEG; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function easeInOutCubic(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function latLngToVec(lat, lng, alt = 1) {
    const phi = toRad(lat);
    const lam = toRad(lng);
    const cosPhi = Math.cos(phi);
    return {
      x: alt * cosPhi * Math.sin(lam),
      y: alt * Math.sin(phi),
      z: alt * cosPhi * Math.cos(lam)
    };
  }

  function haversineKm(a, b) {
    if (!a || !b) return 0;
    if (globalScope && globalScope.ViajeGeo && typeof globalScope.ViajeGeo.distanceKm === 'function') {
      return globalScope.ViajeGeo.distanceKm(a, b);
    }
    const lat1 = Number(a.lat);
    const lng1 = Number(a.lng);
    const lat2 = Number(b.lat);
    const lng2 = Number(b.lng);
    if (!Number.isFinite(lat1) || !Number.isFinite(lng1) || !Number.isFinite(lat2) || !Number.isFinite(lng2)) {
      return 0;
    }
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const sinLat = Math.sin(dLat * 0.5);
    const sinLng = Math.sin(dLng * 0.5);
    const h = sinLat * sinLat + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLng * sinLng;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(Math.max(0, h))));
  }

  function slerpLatLng(a, b, t) {
    const va = latLngToVec(a.lat, a.lng, 1);
    const vb = latLngToVec(b.lat, b.lng, 1);
    const dot = clamp(va.x * vb.x + va.y * vb.y + va.z * vb.z, -1, 1);
    const omega = Math.acos(dot);
    if (omega < 0.0001) return { lat: a.lat, lng: a.lng };
    const sinO = Math.sin(omega);
    if (Math.abs(sinO) < 1e-6) {
      // Antipodal points (dot ≈ -1): rotate along a deterministic great circle
      const ref = Math.abs(va.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
      const ax = va.y * ref.z - va.z * ref.y;
      const ay = va.z * ref.x - va.x * ref.z;
      const az = va.x * ref.y - va.y * ref.x;
      const aLen = Math.hypot(ax, ay, az) || 1;
      const ux = ax / aLen, uy = ay / aLen, uz = az / aLen;
      const px = uy * va.z - uz * va.y;
      const py = uz * va.x - ux * va.z;
      const pz = ux * va.y - uy * va.x;
      const theta = Math.PI * t;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const x = va.x * cosT + px * sinT;
      const y = va.y * cosT + py * sinT;
      const z = va.z * cosT + pz * sinT;
      return {
        lat: toDeg(Math.asin(clamp(y, -1, 1))),
        lng: toDeg(Math.atan2(x, z))
      };
    }
    const w1 = Math.sin((1 - t) * omega) / sinO;
    const w2 = Math.sin(t * omega) / sinO;
    const x = va.x * w1 + vb.x * w2;
    const y = va.y * w1 + vb.y * w2;
    const z = va.z * w1 + vb.z * w2;
    return {
      lat: toDeg(Math.asin(clamp(y, -1, 1))),
      lng: toDeg(Math.atan2(x, z))
    };
  }

  function parseCssColorLuminance(colorStr) {
    if (!colorStr) return null;
    const s = colorStr.trim();
    let r, g, b;
    if (s.startsWith('#')) {
      const hex = s.slice(1);
      if (hex.length === 3) {
        r = parseInt(hex[0] + hex[0], 16);
        g = parseInt(hex[1] + hex[1], 16);
        b = parseInt(hex[2] + hex[2], 16);
      } else if (hex.length >= 6) {
        r = parseInt(hex.slice(0, 2), 16);
        g = parseInt(hex.slice(2, 4), 16);
        b = parseInt(hex.slice(4, 6), 16);
      }
    } else {
      const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
      if (m) {
        r = Number(m[1]);
        g = Number(m[2]);
        b = Number(m[3]);
      }
    }
    if (![r, g, b].every(Number.isFinite)) return null;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }

  function inferTransportMode(km) {
    if (globalScope && globalScope.ViajeEngine && typeof globalScope.ViajeEngine.inferTransportMode === 'function') {
      return globalScope.ViajeEngine.inferTransportMode(km);
    }
    const d = Number(km);
    if (!Number.isFinite(d) || d < 30) return 'local';
    if (d < 140) return 'car';
    if (d < 360) return 'bus';
    if (d < 900) return 'train';
    return 'flight';
  }

  function derivePassportCode(stop) {
    if (stop.code && typeof stop.code === 'string') return stop.code.toUpperCase().slice(0, 4);
    const city = String(stop.city || stop.placeName || stop.title || '').trim();
    if (stop.countryCode && String(stop.countryCode).length >= 2) {
      const cc = String(stop.countryCode).toUpperCase();
      if (cc === 'CL') return 'CHL';
      if (cc === 'ES') return 'ESP';
      if (cc === 'FR') return 'FRA';
      if (cc === 'IT') return 'ITA';
      if (cc === 'PT') return 'PRT';
      if (cc === 'GB' || cc === 'UK') return 'GBR';
      if (cc === 'DE') return 'DEU';
      if (cc === 'NL') return 'NLD';
      if (cc === 'BE') return 'BEL';
      if (cc === 'CH') return 'CHE';
      if (cc === 'AT') return 'AUT';
      if (cc === 'GR') return 'GRC';
      return cc.slice(0, 3);
    }
    return city ? city.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'STP' : 'STP';
  }

  function parseOptionalNonNegKm(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === '' || typeof rawVal === 'boolean') {
      return null;
    }
    const num = Number(rawVal);
    return Number.isFinite(num) ? Math.max(0, num) : null;
  }

  function normalizeJourney(journey) {
    const rawStops = Array.isArray(journey?.stops) ? journey.stops : [];
    const rawSegments = Array.isArray(journey?.segments) ? journey.segments : [];
    const stops = [];

    for (let i = 0; i < rawStops.length; i++) {
      const s = rawStops[i];
      if (!s) continue;
      const lat = Number(s.lat);
      const lng = Number(s.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const idxNum = stops.length;
      const key = String(s.key ?? s.stopKey ?? s.id ?? `stop-${idxNum}`);
      const city = String(s.title || s.city || s.placeName || s.name || `Parada ${idxNum + 1}`);
      const country = String(s.country || '');
      const indexLabel = String(s.indexLabel || s.index || String(idxNum + 1).padStart(2, '0'));
      const code = derivePassportCode(s);
      const coverPhoto =
        (s.coverPhotoId && Array.isArray(s.photos) ? s.photos.find((p) => p && p.id === s.coverPhotoId) : null) ||
        (Array.isArray(s.photos) && s.photos.length ? s.photos[0] : null);
      const coverUrl =
        s.coverThumbUrl ||
        s.coverUrl ||
        s.thumbUrl ||
        s.coverPhoto?.thumbUrl ||
        s.coverPhoto?.thumbDataUrl ||
        s.coverPhoto?.img ||
        coverPhoto?.thumbUrl ||
        coverPhoto?.thumbDataUrl ||
        coverPhoto?.img ||
        coverPhoto?.fullUrl ||
        coverPhoto?.fullDataUrl ||
        coverPhoto?.dataUrl ||
        coverPhoto?.url ||
        '';

      stops.push({
        key,
        id: key,
        indexNum: idxNum,
        indexLabel,
        code,
        city,
        country,
        countryCode: s.countryCode || '',
        lat: clamp(lat, -85, 85),
        lng,
        coverUrl,
        dateLabel: s.dateLabel || s.dateRangeLabel || '',
        dms: s.dms || '',
        notes: Array.isArray(s.notes) ? s.notes : [],
        photos: Array.isArray(s.photos) ? s.photos : [],
        isLocked: Boolean(s.isLocked || (s.lockInfo && s.lockInfo.isLocked && !s.lockInfo.unlockedAt)),
        raw: s,
        nextLeg: s.nextLeg || null
      });
    }

    const stopByKey = new Map(stops.map((s) => [s.key, s]));
    const segments = [];

    if (rawSegments.length > 0) {
      for (let i = 0; i < rawSegments.length; i++) {
        const matched = rawSegments[i];
        if (!matched) continue;
        const fromKeyCandidate = matched.fromKey ?? matched.fromStopKey ?? matched.from?.key;
        const toKeyCandidate = matched.toKey ?? matched.toStopKey ?? matched.to?.key;
        let from = fromKeyCandidate != null ? stopByKey.get(String(fromKeyCandidate)) : null;
        let to = toKeyCandidate != null ? stopByKey.get(String(toKeyCandidate)) : null;
        if (!from && Number.isInteger(matched.fromIndex)) {
          from = stops[matched.fromIndex - 1] || stops[matched.fromIndex] || null;
        }
        if (!to && Number.isInteger(matched.toIndex)) {
          to = stops[matched.toIndex - 1] || stops[matched.toIndex] || null;
        }
        if (!from || !to) continue;

        const computedKm = haversineKm(from, to);
        const parsedKm = parseOptionalNonNegKm(matched.km) ?? parseOptionalNonNegKm(matched.distanceKm);
        const km = parsedKm !== null ? parsedKm : computedKm;
        let mode = String(matched.mode || matched.transport || inferTransportMode(km)).toLowerCase();
        if (mode === 'road') mode = 'car';
        if (!VEHICLE_ICONS[mode]) mode = inferTransportMode(km);

        const label = String(matched.label || matched.transportLabel || matched.modeLabel || MODE_LABELS[mode] || 'Tramo');
        const routeName = String(matched.routeName || matched.detail || label);

        const segObj = {
          index: segments.length,
          fromKey: from.key,
          toKey: to.key,
          fromStop: from,
          toStop: to,
          isReturnArc: Boolean(matched.isReturnArc),
          fromBaseStop: matched.fromBaseStop || null,
          mode,
          km,
          label,
          routeName,
          raw: matched
        };
        segments.push(segObj);
        if (!from.nextLeg && !segObj.isReturnArc) {
          from.nextLeg = segObj;
        }
      }
    } else {
      for (let i = 0; i < stops.length - 1; i++) {
        const from = stops[i];
        const to = stops[i + 1];
        const matched = from.nextLeg || null;

        const computedKm = haversineKm(from, to);
        const parsedKm = parseOptionalNonNegKm(matched?.km) ?? parseOptionalNonNegKm(matched?.distanceKm);
        const km = parsedKm !== null ? parsedKm : computedKm;
        let mode = String(matched?.mode || matched?.transport || inferTransportMode(km)).toLowerCase();
        if (mode === 'road') mode = 'car';
        if (!VEHICLE_ICONS[mode]) mode = inferTransportMode(km);

        const label = String(matched?.label || matched?.transportLabel || matched?.modeLabel || MODE_LABELS[mode] || 'Tramo');
        const routeName = String(matched?.routeName || matched?.detail || label);

        const segObj = {
          index: i,
          fromKey: from.key,
          toKey: to.key,
          fromStop: from,
          toStop: to,
          isReturnArc: false,
          fromBaseStop: null,
          mode,
          km,
          label,
          routeName,
          raw: matched
        };
        segments.push(segObj);
        from.nextLeg = segObj;
      }
    }

    return { stops, segments };
  }

  // =========================================================================
  // GLOBE VIEW CONTROLLER
  // =========================================================================
  class GlobeViewController {
    constructor(options = {}) {
      if (!options.canvas) {
        throw new Error('ViajeGlobeView.createGlobeView requires a <canvas> element.');
      }
      this.stageEl = options.stageEl || options.canvas.parentElement || document.body;
      this.canvas = options.canvas;
      this.ctx = this.canvas.getContext('2d');
      this.pinsLayer = options.pinsLayer || null;
      this.vehicleEl = options.vehicleEl || null;

      this.onSelectStop = typeof options.onSelectStop === 'function' ? options.onSelectStop : null;
      this.onPickCoords = typeof options.onPickCoords === 'function' ? options.onPickCoords : null;
      this.onTourUpdate = typeof options.onTourUpdate === 'function' ? options.onTourUpdate : null;
      this.onTourStop = typeof options.onTourStop === 'function' ? options.onTourStop : null;

      this.stops = [];
      this.segments = [];
      this.activeStopKey = null;
      this.pickMode = false;

      this.cam = {
        lat: 12,
        lng: -32,
        zoom: 1.0,
        targetLat: 12,
        targetLng: -32,
        targetZoom: 1.0,
        velLat: 0,
        velLng: 0,
        dragging: false,
        pinching: false,
        lastX: 0,
        lastY: 0,
        lastMoveTime: 0
      };

      this.tour = {
        state: 'idle', // 'idle' | 'playing' | 'paused'
        playing: false,
        legIndex: 0,
        segIndex: 0,
        phase: 'stay', // 'stay' | 'transit'
        phaseStart: 0,
        pausedElapsed: 0,
        pausedProgress: 0,
        stayDuration: 2300,
        transitDuration: 2600,
        t: 0,
        maxIndex: -1
      };

      this.pinMap = new Map();
      this.pinDims = new Map();
      this.pinMotion = new Map();

      this.activePointers = new Map();
      this.prevPinchDist = 0;
      this.prevPinchMid = null;
      this.lastTapTime = 0;
      this.lastTapPos = { x: 0, y: 0 };
      this.lastGestureSuppressTime = 0;
      this.hadPinchInGesture = false;

      this.lastNow = 0;
      this.rafId = 0;
      this.destroyed = false;
      this.viewport = { w: 1, h: 1, R: 200, cx: 0.5, cy: 0.5, cyOffset: 0 };

      this._tokens = { ...DEFAULT_TOKENS };
      this._isLight = true;

      this._bindEvents();
      this.resize();
      this._startLoop();
    }

    // -----------------------------------------------------------------------
    // CSS TOKEN & THEME READING (REAL-TIME PALETTE SWITCHING)
    // -----------------------------------------------------------------------
    _refreshTokens() {
      if (typeof getComputedStyle === 'undefined' || !document?.documentElement) return;
      const cs = getComputedStyle(document.documentElement);
      for (const key of Object.keys(DEFAULT_TOKENS)) {
        const val = cs.getPropertyValue(key).trim();
        this._tokens[key] = val || DEFAULT_TOKENS[key];
      }
      const attrPalette = (
        document.documentElement.getAttribute('data-palette') ||
        document.documentElement.getAttribute('data-theme') ||
        ''
      ).toLowerCase();

      if (attrPalette === 'editorial' || attrPalette === 'day' || attrPalette === 'light') {
        this._isLight = true;
      } else if (attrPalette === 'nocturnal' || attrPalette === 'mediterranean' || attrPalette === 'night' || attrPalette === 'atlantic' || attrPalette === 'dark') {
        this._isLight = false;
      } else {
        const lum = parseCssColorLuminance(this._tokens['--surface-solid']);
        this._isLight = lum === null ? true : lum > 0.45;
      }
    }

    _cssVar(name) {
      return this._tokens[name] || DEFAULT_TOKENS[name] || '';
    }

    _isMobileViewport() {
      return this.viewport.w <= 820;
    }

    _updateViewportMetrics() {
      const rect = (this.stageEl || this.canvas).getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width) || globalScope.innerWidth || 1);
      const h = Math.max(1, Math.round(rect.height) || globalScope.innerHeight || 1);
      const mobile = w <= 820;
      const cyOffset = mobile ? -28 : 0;
      const R = Math.min(w, h) * (mobile ? 0.39 : 0.36) * this.cam.zoom;
      this.viewport = {
        w,
        h,
        R,
        cx: w * 0.5,
        cy: h * 0.5 + cyOffset,
        cyOffset,
        mobile
      };
    }

    resize() {
      if (this.destroyed) return;
      const rect = (this.stageEl || this.canvas).getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width) || globalScope.innerWidth || 1);
      const h = Math.max(1, Math.round(rect.height) || globalScope.innerHeight || 1);
      const dpr = Math.min(globalScope.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      if (this.ctx) {
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      this._updateViewportMetrics();
      this._measureAllPins();
    }

    refreshLayout() {
      this.resize();
    }

    // -----------------------------------------------------------------------
    // 3D ORTHOGRAPHIC PROJECTION & EXACT INVERSE (screenToLatLng)
    // -----------------------------------------------------------------------
    _projectRaw(lat, lng, alt, w, h, R, cyOffset) {
      const v = latLngToVec(lat, lng, alt);
      const cl = Math.cos(toRad(-this.cam.lng));
      const sl = Math.sin(toRad(-this.cam.lng));
      const x1 = v.x * cl + v.z * sl;
      const z1 = -v.x * sl + v.z * cl;
      const cp = Math.cos(toRad(this.cam.lat));
      const sp = Math.sin(toRad(this.cam.lat));
      const y2 = v.y * cp - z1 * sp;
      const z2 = v.y * sp + z1 * cp;
      return {
        sx: w * 0.5 + x1 * R,
        sy: h * 0.5 + cyOffset - y2 * R,
        z: z2
      };
    }

    latLngToScreen(lat, lng, alt = 1) {
      this._updateViewportMetrics();
      const { w, h, R, cyOffset } = this.viewport;
      return this._projectRaw(lat, lng, alt, w, h, R, cyOffset);
    }

    screenToLatLng(sx, sy) {
      this._updateViewportMetrics();
      const { R, cx, cy } = this.viewport;
      if (R <= 0) return null;
      const x1 = (sx - cx) / R;
      const y2 = -(sy - cy) / R;
      const r2 = x1 * x1 + y2 * y2;
      if (r2 > 1) return null;
      const z2 = Math.sqrt(Math.max(0, 1 - r2));

      const cp = Math.cos(toRad(this.cam.lat));
      const sp = Math.sin(toRad(this.cam.lat));
      const vy = y2 * cp + z2 * sp;
      const z1 = -y2 * sp + z2 * cp;

      const cl = Math.cos(toRad(-this.cam.lng));
      const sl = Math.sin(toRad(-this.cam.lng));
      const vx = x1 * cl - z1 * sl;
      const vz = x1 * sl + z1 * cl;

      return {
        lat: toDeg(Math.asin(clamp(vy, -1, 1))),
        lng: toDeg(Math.atan2(vx, vz))
      };
    }

    // -----------------------------------------------------------------------
    // DYNAMIC JOURNEY BINDING & NON-DESTRUCTIVE PINS
    // -----------------------------------------------------------------------
    setJourney(journey, activeStopKey = null) {
      const normalized = normalizeJourney(journey);
      const prevActive = this.tour.state !== 'idle';
      if (prevActive && normalized.stops.length === 0) {
        this.stopTour('empty');
      }

      this.stops = normalized.stops;
      this.segments = normalized.segments;

      if (activeStopKey !== undefined && activeStopKey !== null) {
        this.activeStopKey = String(activeStopKey);
      } else if (this.activeStopKey && !this.stops.some((s) => s.key === this.activeStopKey)) {
        this.activeStopKey = this.stops[0]?.key || null;
      } else if (!this.activeStopKey && this.stops.length > 0) {
        this.activeStopKey = this.stops[0].key;
      }

      this._syncPinsDOM();
      this._updateActivePinClasses();
    }

    setActiveStop(stopKey, options = {}) {
      const opts = typeof options === 'boolean' ? { fly: options } : (options || {});
      const shouldFly = opts.fly !== false;
      const key = stopKey != null ? String(stopKey) : null;
      const prevStop = this.stops.find((s) => s.key === this.activeStopKey) || null;
      this.activeStopKey = key;
      this._updateActivePinClasses();

      const nextStop = this.stops.find((s) => s.key === key) || null;
      if (nextStop && shouldFly) {
        const targetZoom = typeof opts.zoom === 'number' && Number.isFinite(opts.zoom)
          ? opts.zoom
          : this._getStopSmartZoom(nextStop, prevStop);
        this.flyTo(nextStop.lat, nextStop.lng, targetZoom);
      }
    }

    _getStopSmartZoom(stop, prevStop) {
      let nearestKm = Infinity;
      for (const other of this.stops) {
        if (other.key === stop.key) continue;
        const d = haversineKm(stop, other);
        if (d > 0.1 && d < nearestKm) nearestKm = d;
      }
      const isChile = stop.country === 'Chile' || (stop.lat < -17 && stop.lat > -56 && stop.lng < -66 && stop.lng > -76);
      let baseZ;
      if (isChile) {
        baseZ = nearestKm < 90 ? 22 : 18;
      } else if (nearestKm < 40) {
        baseZ = 18;
      } else if (nearestKm < 140) {
        baseZ = 9.5;
      } else {
        baseZ = 3.8;
      }

      if (prevStop) {
        const prevIsChile = prevStop.country === 'Chile' || (prevStop.lat < -17 && prevStop.lat > -56 && prevStop.lng < -66 && prevStop.lng > -76);
        const legKm = haversineKm(prevStop, stop);
        if (prevIsChile === isChile || legKm < 650) {
          return clamp(Math.max(baseZ, Math.min(this.cam.targetZoom, 38)), MIN_ZOOM, MAX_ZOOM);
        }
      }
      return baseZ;
    }

    _buildPinInnerHTML(stop) {
      const avatarHtml = stop.isLocked
        ? `<span class="pin-lock-badge" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></span>`
        : (stop.coverUrl
          ? `<img class="pin-avatar" src="${escapeHtml(stop.coverUrl)}" alt="" loading="lazy" />`
          : `<span class="pin-avatar pin-avatar-fallback" style="display:grid;place-items:center;background:var(--accent-soft);color:var(--accent);font-family:var(--font-mono,monospace);font-size:10px;font-weight:700;">${escapeHtml(stop.indexLabel)}</span>`);
      const subText = stop.isLocked
        ? `${escapeHtml(stop.indexLabel)} · BLOQUEADA`
        : `${escapeHtml(stop.indexLabel)} · ${escapeHtml(stop.code)}`;
      return `
        <div class="pin-capsule">
          ${avatarHtml}
          <div class="pin-text">
            <div class="pin-label">${escapeHtml(stop.city)}</div>
            <div class="pin-sub">${subText}</div>
          </div>
          <span class="pin-compact-num">${escapeHtml(stop.indexLabel)}</span>
        </div>
      `;
    }

    _syncPinsDOM() {
      if (!this.pinsLayer) return;
      const validKeys = new Set(this.stops.map((s) => s.key));

      // Remove stale pins & motion entries
      for (const [key, el] of this.pinMap.entries()) {
        if (!validKeys.has(key)) {
          el.remove();
          this.pinMap.delete(key);
          this.pinDims.delete(key);
          this.pinMotion.delete(key);
        }
      }

      // Create or update pins non-destructively
      for (const s of this.stops) {
        let el = this.pinMap.get(s.key);
        const sig = `${s.city}|${s.indexLabel}|${s.code}|${s.coverUrl}|${s.isLocked ? 'L' : 'O'}`;
        if (!el) {
          el = document.createElement('div');
          el.className = 'globe-pin' + (s.key === this.activeStopKey ? ' active' : '');
          el.classList.toggle('is-locked', Boolean(s.isLocked));
          el.dataset.stopKey = s.key;
          el.setAttribute('role', 'button');
          el.setAttribute('tabindex', '0');
          el.setAttribute('aria-label', s.country ? `${s.city}, ${s.country}` : s.city);
          el.innerHTML = this._buildPinInnerHTML(s);
          el._sig = sig;

          const activatePin = (e) => {
            e.stopPropagation();
            if (this.pickMode) return;
            if (this.cam.pinching || performance.now() - this.lastGestureSuppressTime < 260) return;
            if (this.tour.state === 'playing') this.pauseTour('user-gesture');
            this.setActiveStop(s.key, { fly: true });
            if (this.onSelectStop) this.onSelectStop(s.key, s);
          };

          el.addEventListener('click', activatePin);
          el.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              activatePin(e);
            }
          });

          this.pinsLayer.appendChild(el);
          this.pinMap.set(s.key, el);
          this._measurePin(s.key, el);
        } else if (el._sig !== sig) {
          const wasCompact = el.classList.contains('compact');
          if (wasCompact) el.classList.remove('compact');
          el.innerHTML = this._buildPinInnerHTML(s);
          el.classList.toggle('is-locked', Boolean(s.isLocked));
          el.setAttribute('aria-label', s.country ? `${s.city}, ${s.country}` : s.city);
          el._sig = sig;
          this._measurePin(s.key, el);
          if (wasCompact) el.classList.add('compact');
        } else {
          el.classList.toggle('is-locked', Boolean(s.isLocked));
        }
      }
    }

    _measurePin(key, el) {
      if (!el) return;
      const wasHidden = el.style.display === 'none';
      const wasCompact = el.classList.contains('compact');
      if (wasCompact) el.classList.remove('compact');
      if (wasHidden) {
        el.style.visibility = 'hidden';
        el.style.display = 'block';
      }
      const rect = el.getBoundingClientRect();
      this.pinDims.set(key, {
        w: Math.max(76, rect.width || 96),
        h: Math.max(30, rect.height || 34)
      });
      if (wasHidden) {
        el.style.display = 'none';
        el.style.visibility = '';
      }
      if (wasCompact) el.classList.add('compact');
    }

    _measureAllPins() {
      for (const [key, el] of this.pinMap.entries()) {
        this._measurePin(key, el);
      }
    }

    _updateActivePinClasses() {
      for (const [key, el] of this.pinMap.entries()) {
        el.classList.toggle('active', key === this.activeStopKey);
      }
    }

    // -----------------------------------------------------------------------
    // CAMERA NAVIGATION, REGION FOCUS & PICK-ON-GLOBE MODE
    // -----------------------------------------------------------------------
    flyTo(lat, lng, zoom) {
      this.cam.velLat = 0;
      this.cam.velLng = 0;
      this.cam.targetLat = clamp(Number(lat) || 0, -78, 78);
      this.cam.targetLng = Number(lng) || 0;
      if (typeof zoom === 'number' && Number.isFinite(zoom)) {
        this.cam.targetZoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
      }
    }

    zoomIn() {
      this.cam.targetZoom = clamp(this.cam.targetZoom * 1.45, MIN_ZOOM, MAX_ZOOM);
    }

    zoomOut() {
      this.cam.targetZoom = clamp(this.cam.targetZoom * 0.69, MIN_ZOOM, MAX_ZOOM);
    }

    setZoom(zoom) {
      if (typeof zoom === 'number' && Number.isFinite(zoom)) {
        this.cam.targetZoom = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
      }
    }

    getZoom() {
      return this.cam.zoom;
    }

    getCamera() {
      return {
        lat: this.cam.lat,
        lng: this.cam.lng,
        zoom: this.cam.zoom,
        targetLat: this.cam.targetLat,
        targetLng: this.cam.targetLng,
        targetZoom: this.cam.targetZoom
      };
    }

    focusRegion(region) {
      if (this.tour.state === 'playing') this.pauseTour('user-gesture');
      if (region === 'chile') {
        const chileStops = this.stops.filter((s) => s.lat < -17 && s.lat > -56 && s.lng < -66 && s.lng > -76);
        if (chileStops.length >= 2) {
          this._fitSubset(chileStops, 16, 26);
        } else {
          this.flyTo(-34.45, -71.22, 16);
        }
        return;
      }
      if (region === 'atlantic') {
        this.flyTo(12, -32, 1.0);
        return;
      }
      if (region === 'europe') {
        const euStops = this.stops.filter((s) => s.lat >= 34 && s.lat <= 72 && s.lng >= -12 && s.lng <= 35);
        if (euStops.length >= 2) {
          this._fitSubset(euStops, 2.8, 7.0);
        } else {
          this.flyTo(44.6, 6.2, 3.2);
        }
        return;
      }
      if (region === 'fit') {
        if (this.stops.length === 0) {
          this.flyTo(12, -32, 1.0);
        } else if (this.stops.length === 1) {
          this.flyTo(this.stops[0].lat, this.stops[0].lng, 6.0);
        } else {
          this._fitSubset(this.stops, 0.95, 28);
        }
      }
    }

    _fitSubset(subset, minZ, maxZ) {
      let sx = 0, sy = 0, sz = 0;
      for (const s of subset) {
        const v = latLngToVec(s.lat, s.lng, 1);
        sx += v.x;
        sy += v.y;
        sz += v.z;
      }
      const mag = Math.hypot(sx, sy, sz) || 1;
      const cx = sx / mag, cy = sy / mag, cz = sz / mag;
      const centerLat = toDeg(Math.asin(clamp(cy, -1, 1)));
      const centerLng = toDeg(Math.atan2(cx, cz));

      let maxAngle = 0;
      for (const s of subset) {
        const v = latLngToVec(s.lat, s.lng, 1);
        const dot = clamp(v.x * cx + v.y * cy + v.z * cz, -1, 1);
        const ang = Math.acos(dot);
        if (ang > maxAngle) maxAngle = ang;
      }

      const factor = this._isMobileViewport() ? 0.39 : 0.36;
      const sinSpan = Math.max(0.015, Math.sin(Math.min(maxAngle, 1.32)));
      const fitZoom = clamp((0.38 / factor) / sinSpan, minZ, maxZ);
      this.flyTo(centerLat, centerLng, fitZoom);
    }

    setPickMode(enabled) {
      const next = Boolean(enabled);
      if (next && this.tour.state === 'playing') {
        this.pauseTour('pick-mode');
      }
      this.pickMode = next;
      this.canvas.style.cursor = this.pickMode ? 'crosshair' : '';
      if (this.stageEl) {
        this.stageEl.classList.toggle('is-pick-mode', this.pickMode);
      }
      if (this.pinsLayer) {
        this.pinsLayer.style.pointerEvents = this.pickMode ? 'none' : '';
      }
    }

    isPickMode() {
      return this.pickMode;
    }

    // -----------------------------------------------------------------------
    // TWO-PHASE CINEMATIC TOUR WITH ADAPTIVE ZOOM CURVES
    // -----------------------------------------------------------------------
    getTourState() {
      return this.tour.state;
    }

    isTourPlaying() {
      return this.tour.state === 'playing';
    }

    isTourPaused() {
      return this.tour.state === 'paused';
    }

    isTourActive() {
      return this.tour.state !== 'idle';
    }

    _getStopTourZoom(stop) {
      if (!stop) return 4.8;
      const adjKms = [];
      for (const seg of this.segments) {
        if (seg && (seg.fromKey === stop.key || seg.toKey === stop.key)) {
          adjKms.push(seg.km);
        }
      }
      const minKm = adjKms.length ? Math.min(...adjKms) : Infinity;

      if (minKm < 85) {
        // Short regional hops like Talca <-> Curicó (~68 km)
        return adjKms.length > 1 && Math.max(...adjKms) > 120 ? 40 : 42;
      }
      if (minKm < 350) {
        // Intercity legs like Curicó <-> Santiago (~195 km)
        return 26;
      }
      if (minKm < 900) {
        // High-speed rail / European regional legs like Barcelona <-> Madrid (~505 km)
        return 6.0;
      }
      if (minKm < 2500) {
        // Medium continental flights like Madrid <-> Paris <-> Rome (~1050 km)
        return 5.0;
      }
      const isChile = stop.country === 'Chile' || (stop.lat < -17 && stop.lat > -56 && stop.lng < -66 && stop.lng > -76);
      return isChile ? 18 : 4.8;
    }

    _getTransitZoom(from, to, leg, t) {
      let z0 = this._getStopTourZoom(from);
      let z1 = this._getStopTourZoom(to);
      let midZ;

      if (leg.km > 2500) {
        // Dramatic orbital pull-back for intercontinental flights (e.g. SCL -> BCN)
        midZ = 1.05;
        z1 = Math.min(z1, 4.4);
      } else if (leg.km < 100) {
        // Car / local (< 100 km): stay crisp at ~34-42x
        z0 = Math.max(z0, 40);
        z1 = Math.max(z1, 40);
        midZ = leg.km < 25 ? 44 : 34;
      } else if (leg.km <= 350) {
        // Bus / road (100-350 km): ~22-38x
        midZ = 22;
      } else if (leg.km <= 900) {
        // European train / short hop (350-900 km): ~5-7x
        z0 = Math.max(5.4, Math.min(z0, 6.8));
        z1 = Math.max(5.4, Math.min(z1, 6.8));
        midZ = 5.2;
      } else {
        // Continental flights (900-2500 km)
        midZ = 3.2;
      }

      const edgeZ = Math.exp(Math.log(z0) * (1 - t) + Math.log(z1) * t);
      const wMid = Math.sin(Math.PI * t);
      return clamp(Math.exp(Math.log(edgeZ) * (1 - wMid) + Math.log(midZ) * wMid), MIN_ZOOM, MAX_ZOOM);
    }

    setTourMaxIndex(maxIdx) {
      const normalized = (typeof maxIdx === 'number' && Number.isFinite(maxIdx) && maxIdx >= 0)
        ? Math.floor(maxIdx)
        : -1;
      this.tour.maxIndex = normalized;
    }

    startTour(startIndex = 0) {
      if (this.stops.length === 0) {
        this.stopTour('empty');
        return false;
      }
      if (this.pickMode) this.setPickMode(false);
      const maxAllowed = this.tour.maxIndex >= 0
        ? Math.min(this.tour.maxIndex, this.stops.length - 1)
        : this.stops.length - 1;
      const idx = clamp(Math.floor(Number(startIndex) || 0), 0, maxAllowed);
      this.tour.state = 'playing';
      this.tour.playing = true;
      this.tour.pausedElapsed = 0;
      this.tour.pausedProgress = 0;
      this._enterTourStay(idx, performance.now());
      return true;
    }

    pauseTour(reason = 'manual') {
      if (this.tour.state !== 'playing') return false;
      const elapsed = Math.max(0, performance.now() - this.tour.phaseStart);
      this.tour.pausedElapsed = elapsed;
      this.tour.state = 'paused';
      this.tour.playing = false;

      const leg = this.segments[this.tour.segIndex] || null;
      const isTransit = this.tour.phase === 'transit';
      const from = isTransit && leg
        ? (leg.fromStop || this.stops.find((s) => s.key === leg.fromKey) || null)
        : null;
      const to = isTransit && leg
        ? (leg.toStop || this.stops.find((s) => s.key === leg.toKey) || null)
        : null;
      const phaseDenom = isTransit
        ? this.tour.transitDuration
        : (this.tour.segIndex >= this.segments.length ? 2800 : this.tour.stayDuration);

      if (this.onTourUpdate) {
        this.onTourUpdate({
          state: 'paused',
          playing: false,
          paused: true,
          phase: this.tour.phase,
          phaseChanged: true,
          stopIndex: this.tour.legIndex,
          legIndex: this.tour.legIndex,
          totalStops: this.stops.length,
          stop: this.stops[this.tour.legIndex] || null,
          segIndex: this.tour.segIndex,
          segment: leg,
          fromStop: from,
          toStop: to,
          progress: this.tour.pausedProgress,
          phaseProgress: Math.min(1, elapsed / Math.max(1, phaseDenom)),
          t: this.tour.t,
          gateBlocked: reason === 'locked_gate',
          reason
        });
      }
      return true;
    }

    resumeTour() {
      if (this.tour.state !== 'paused') return false;
      if (this.stops.length === 0) {
        this.stopTour('empty');
        return false;
      }
      if (this.tour.maxIndex >= 0 && this.tour.phase === 'stay' && this.tour.legIndex >= this.tour.maxIndex) {
        if (this.onTourUpdate) {
          this.onTourUpdate({
            state: 'paused',
            playing: false,
            paused: true,
            phase: 'stay',
            phaseChanged: false,
            stopIndex: this.tour.legIndex,
            legIndex: this.tour.legIndex,
            totalStops: this.stops.length,
            stop: this.stops[this.tour.legIndex] || null,
            segIndex: this.tour.segIndex,
            segment: null,
            fromStop: null,
            toStop: null,
            progress: this.tour.pausedProgress,
            phaseProgress: 0,
            t: 0,
            gateBlocked: true,
            reason: 'locked_gate'
          });
        }
        return false;
      }
      if (this.pickMode) this.setPickMode(false);

      this.tour.phaseStart = performance.now() - this.tour.pausedElapsed;
      this.tour.state = 'playing';
      this.tour.playing = true;

      let stop = this.stops[this.tour.legIndex] || null;
      let leg = null;
      let from = null;
      let to = null;

      if (this.tour.phase === 'stay') {
        if (!stop) {
          this.stopTour('empty');
          return false;
        }
        this.setActiveStop(stop.key, { fly: false });
        this.flyTo(stop.lat, stop.lng, this._getStopTourZoom(stop));
      } else if (this.tour.phase === 'transit') {
        leg = this.segments[this.tour.segIndex] || null;
        from = leg ? (leg.fromStop || this.stops.find((s) => s.key === leg.fromKey) || null) : null;
        to = leg ? (leg.toStop || this.stops.find((s) => s.key === leg.toKey) || null) : null;
        if (!leg || !from || !to) {
          this.stopTour('completed');
          return false;
        }
        stop = stop || from;
        this.cam.velLat = 0;
        this.cam.velLng = 0;
        this._configureVehicleEl(leg);
        if (this.vehicleEl) {
          this.vehicleEl.style.display = 'block';
        }
      }

      const phaseDenom = this.tour.phase === 'transit'
        ? this.tour.transitDuration
        : (this.tour.segIndex >= this.segments.length ? 2800 : this.tour.stayDuration);

      if (this.onTourUpdate) {
        this.onTourUpdate({
          state: 'playing',
          playing: true,
          paused: false,
          phase: this.tour.phase,
          phaseChanged: true,
          stopIndex: this.tour.legIndex,
          legIndex: this.tour.legIndex,
          totalStops: this.stops.length,
          stop,
          segIndex: this.tour.segIndex,
          segment: this.tour.phase === 'transit' ? leg : null,
          fromStop: from,
          toStop: to,
          progress: this.tour.pausedProgress,
          phaseProgress: Math.min(1, this.tour.pausedElapsed / Math.max(1, phaseDenom)),
          t: this.tour.t
        });
      }
      return true;
    }

    stopTour(reason = 'manual') {
      if (this.tour.state === 'idle') {
        if (this.vehicleEl) this.vehicleEl.style.display = 'none';
        return;
      }
      this.tour.state = 'idle';
      this.tour.playing = false;
      this.tour.legIndex = 0;
      this.tour.segIndex = 0;
      this.tour.phase = 'stay';
      this.tour.phaseStart = 0;
      this.tour.pausedElapsed = 0;
      this.tour.pausedProgress = 0;
      this.tour.t = 0;
      if (this.vehicleEl) this.vehicleEl.style.display = 'none';

      if (this.onTourUpdate) {
        this.onTourUpdate({
          state: 'idle',
          playing: false,
          paused: false,
          phase: 'idle',
          phaseChanged: true,
          stopIndex: this.tour.legIndex,
          legIndex: this.tour.legIndex,
          segIndex: this.tour.segIndex,
          totalStops: this.stops.length,
          progress: 0,
          phaseProgress: 0,
          t: 0,
          stop: this.stops[this.tour.legIndex] || null,
          fromStop: null,
          toStop: null,
          segment: null,
          reason
        });
      }
      if (this.onTourStop) {
        this.onTourStop(reason);
      }
    }

    jumpTourStop(delta) {
      if (this.stops.length === 0) return;
      const maxAllowed = this.tour.maxIndex >= 0
        ? Math.min(this.tour.maxIndex, this.stops.length - 1)
        : -1;
      if (this.tour.state === 'idle') {
        const curIdx = this.stops.findIndex((s) => s.key === this.activeStopKey);
        const base = curIdx >= 0 ? curIdx : 0;
        let nextIdx;
        if (maxAllowed >= 0) {
          if (delta > 0 && base >= maxAllowed) {
            if (this.onTourUpdate) {
              this.onTourUpdate({
                state: 'idle',
                playing: false,
                paused: false,
                phase: 'idle',
                phaseChanged: false,
                stopIndex: base,
                legIndex: base,
                totalStops: this.stops.length,
                stop: this.stops[base] || null,
                gateBlocked: true,
                reason: 'locked_gate'
              });
            }
            return;
          }
          nextIdx = clamp(base + delta, 0, maxAllowed);
        } else {
          nextIdx = (base + delta + this.stops.length) % this.stops.length;
        }
        const nextStop = this.stops[nextIdx];
        if (nextStop) {
          this.setActiveStop(nextStop.key, { fly: true });
          if (this.onSelectStop) this.onSelectStop(nextStop.key, nextStop);
        }
        return;
      }
      let nextIdx;
      if (maxAllowed >= 0) {
        if (delta > 0 && this.tour.legIndex >= maxAllowed) {
          if (this.tour.state === 'playing') {
            this.pauseTour('locked_gate');
          } else if (this.onTourUpdate) {
            this.onTourUpdate({
              state: 'paused',
              playing: false,
              paused: true,
              phase: this.tour.phase,
              phaseChanged: false,
              stopIndex: this.tour.legIndex,
              legIndex: this.tour.legIndex,
              totalStops: this.stops.length,
              stop: this.stops[this.tour.legIndex] || null,
              segIndex: this.tour.segIndex,
              segment: null,
              fromStop: null,
              toStop: null,
              progress: this.tour.pausedProgress,
              phaseProgress: 0,
              t: 0,
              gateBlocked: true,
              reason: 'locked_gate'
            });
          }
          return;
        }
        nextIdx = clamp(this.tour.legIndex + delta, 0, maxAllowed);
      } else {
        nextIdx = (this.tour.legIndex + delta + this.stops.length) % this.stops.length;
      }
      if (this.tour.state === 'playing') {
        this._enterTourStay(nextIdx, performance.now());
        return;
      }
      const nextStop = this.stops[nextIdx];
      if (!nextStop) {
        this.stopTour('empty');
        return;
      }
      this.tour.legIndex = nextIdx;
      this.tour.segIndex = this._resolveSegIndexForStop(nextIdx, nextStop);
      this.tour.phase = 'stay';
      this.tour.phaseStart = performance.now();
      this.tour.pausedElapsed = 0;
      this.tour.t = 0;
      if (this.vehicleEl) this.vehicleEl.style.display = 'none';

      this.setActiveStop(nextStop.key, { fly: false });
      this.flyTo(nextStop.lat, nextStop.lng, this._getStopTourZoom(nextStop));

      const totalUnits = Math.max(1, this.segments.length || (this.stops.length - 1));
      const pct = this.tour.segIndex >= totalUnits ? 100 : Math.max(3, (this.tour.segIndex / totalUnits) * 100);
      this.tour.pausedProgress = pct;

      if (this.onTourUpdate) {
        this.onTourUpdate({
          state: 'paused',
          playing: false,
          paused: true,
          phase: 'stay',
          phaseChanged: true,
          stopIndex: nextIdx,
          legIndex: nextIdx,
          segIndex: this.tour.segIndex,
          totalStops: this.stops.length,
          progress: pct,
          phaseProgress: 0,
          t: 0,
          stop: nextStop,
          fromStop: null,
          toStop: null,
          segment: null
        });
      }
    }

    _resolveSegIndexForStop(idx, stop) {
      if (idx >= this.stops.length - 1 || this.segments.length === 0) {
        return this.segments.length;
      }
      if (stop) {
        const found = this.segments.findIndex((seg) => seg && seg.fromKey === stop.key && !seg.fromBaseStop);
        if (found >= 0) return found;
      }
      return clamp(idx, 0, this.segments.length);
    }

    _configureVehicleEl(leg) {
      if (!this.vehicleEl || !leg) return;
      const modeVar = `var(--route-${leg.mode}, var(--accent))`;
      this.vehicleEl.style.setProperty('--vehicle-color', modeVar);
      this.vehicleEl.innerHTML = `
        <div class="tour-vehicle-disc">
          <div class="tour-vehicle-icon">${VEHICLE_ICONS[leg.mode] || VEHICLE_ICONS.flight}</div>
          ${leg.mode !== 'flight' ? '<div class="tour-vehicle-chevron"></div>' : ''}
        </div>
      `;
      this.vehicleEl._iconEl = this.vehicleEl.querySelector('.tour-vehicle-icon');
      this.vehicleEl._chevEl = this.vehicleEl.querySelector('.tour-vehicle-chevron');
    }

    _enterTourStay(idx, nowMs, nextSegIdx) {
      const stop = this.stops[idx];
      if (!stop) {
        this.stopTour('empty');
        return;
      }

      this.tour.legIndex = idx;
      this.tour.segIndex = nextSegIdx !== undefined ? nextSegIdx : this._resolveSegIndexForStop(idx, stop);
      this.tour.phase = 'stay';
      this.tour.phaseStart = nowMs;
      this.tour.pausedElapsed = 0;
      this.tour.t = 0;
      if (this.vehicleEl) this.vehicleEl.style.display = 'none';

      this.setActiveStop(stop.key, { fly: false });
      this.flyTo(stop.lat, stop.lng, this._getStopTourZoom(stop));

      const totalUnits = Math.max(1, this.segments.length || (this.stops.length - 1));
      const pct = this.tour.segIndex >= totalUnits ? 100 : Math.max(3, (this.tour.segIndex / totalUnits) * 100);
      this.tour.pausedProgress = pct;

      if (this.onTourUpdate) {
        this.onTourUpdate({
          state: this.tour.state,
          playing: this.tour.state === 'playing',
          paused: this.tour.state === 'paused',
          phase: 'stay',
          phaseChanged: true,
          stopIndex: idx,
          legIndex: idx,
          segIndex: this.tour.segIndex,
          totalStops: this.stops.length,
          progress: pct,
          phaseProgress: 0,
          t: 0,
          stop,
          fromStop: null,
          toStop: null,
          segment: null
        });
      }
    }

    _enterTourTransit(segIdx, nowMs) {
      const leg = this.segments[segIdx];
      const from = leg ? (leg.fromStop || this.stops.find((s) => s.key === leg.fromKey)) : null;
      const to = leg ? (leg.toStop || this.stops.find((s) => s.key === leg.toKey)) : null;
      if (!from || !to || !leg) {
        this.stopTour('completed');
        return;
      }

      const fromIdx = this.stops.findIndex((s) => s.key === from.key);
      if (fromIdx >= 0) this.tour.legIndex = fromIdx;
      this.tour.segIndex = segIdx;
      this.tour.phase = 'transit';
      this.tour.phaseStart = nowMs;
      this.tour.pausedElapsed = 0;
      this.tour.t = 0;
      this.tour.transitDuration = leg.km > 2500 ? 4000 : leg.km > 900 ? 2800 : 2500;

      this._configureVehicleEl(leg);

      const totalUnits = Math.max(1, this.segments.length || (this.stops.length - 1));
      const pct = ((segIdx + 0.16) / totalUnits) * 100;
      this.tour.pausedProgress = pct;

      if (this.onTourUpdate) {
        this.onTourUpdate({
          state: this.tour.state,
          playing: this.tour.state === 'playing',
          paused: this.tour.state === 'paused',
          phase: 'transit',
          phaseChanged: true,
          stopIndex: this.tour.legIndex,
          legIndex: this.tour.legIndex,
          segIndex: this.tour.segIndex,
          totalStops: this.stops.length,
          progress: pct,
          phaseProgress: 0,
          t: 0,
          stop: from,
          fromStop: from,
          toStop: to,
          segment: leg
        });
      }
    }

    // -----------------------------------------------------------------------
    // RENDER & ANIMATION LOOP (60 / 120Hz FRAME-RATE INDEPENDENT)
    // -----------------------------------------------------------------------
    _startLoop() {
      const tick = (now) => {
        if (this.destroyed) return;
        this._draw(now);
        this.rafId = globalScope.requestAnimationFrame(tick);
      };
      this.rafId = globalScope.requestAnimationFrame(tick);
    }

    _draw(now) {
      const dt = this.lastNow ? clamp((now - this.lastNow) / 1000, 0.001, 0.032) : 1 / 60;
      this.lastNow = now;

      this._refreshTokens();
      this._updateViewportMetrics();
      const { w, h, R, cx, cy, cyOffset, mobile } = this.viewport;
      const ctx = this.ctx;
      if (!ctx) return;
      const isLight = this._isLight;

      // 1. Two-phase cinematic tour state machine
      if (this.tour.state === 'playing' && this.stops.length > 0) {
        const totalUnits = Math.max(1, this.segments.length);
        const elapsed = Math.max(0, now - this.tour.phaseStart);

        if (this.tour.phase === 'stay') {
          if (this.tour.segIndex >= this.segments.length) {
            this.tour.pausedProgress = 100;
            if (this.onTourUpdate) {
              this.onTourUpdate({
                state: this.tour.state,
                playing: true,
                paused: false,
                phase: 'stay',
                phaseChanged: false,
                stopIndex: this.tour.legIndex,
                legIndex: this.tour.legIndex,
                segIndex: this.tour.segIndex,
                totalStops: this.stops.length,
                progress: 100,
                phaseProgress: Math.min(1, elapsed / 2800),
                t: 0,
                stop: this.stops[this.tour.legIndex],
                fromStop: null,
                toStop: null,
                segment: null
              });
            }
            if (elapsed >= 2800) {
              this.stopTour('completed');
              this.focusRegion(this.stops.length > 1 ? 'fit' : 'atlantic');
            }
          } else {
            const stayFrac = Math.min(1, elapsed / this.tour.stayDuration);
            const pct = Math.max(3, ((this.tour.segIndex + 0.16 * stayFrac) / totalUnits) * 100);
            this.tour.pausedProgress = pct;
            if (this.onTourUpdate) {
              this.onTourUpdate({
                state: this.tour.state,
                playing: true,
                paused: false,
                phase: 'stay',
                phaseChanged: false,
                stopIndex: this.tour.legIndex,
                legIndex: this.tour.legIndex,
                segIndex: this.tour.segIndex,
                totalStops: this.stops.length,
                progress: pct,
                phaseProgress: stayFrac,
                t: 0,
                stop: this.stops[this.tour.legIndex],
                fromStop: null,
                toStop: null,
                segment: null
              });
            }
            if (elapsed >= this.tour.stayDuration) {
              if (this.tour.maxIndex >= 0 && this.tour.legIndex >= this.tour.maxIndex) {
                this.pauseTour('locked_gate');
              } else {
                this._enterTourTransit(this.tour.segIndex, now);
              }
            }
          }
        } else if (this.tour.phase === 'transit') {
          const rawT = Math.min(1, elapsed / this.tour.transitDuration);
          this.tour.t = easeInOutCubic(rawT);
          const leg = this.segments[this.tour.segIndex];
          const from = leg ? (leg.fromStop || this.stops.find((s) => s.key === leg.fromKey)) : null;
          const to = leg ? (leg.toStop || this.stops.find((s) => s.key === leg.toKey)) : null;

          if (!from || !to || !leg) {
            this.stopTour('completed');
          } else {
            const pos = slerpLatLng(from, to, this.tour.t);
            this.cam.velLat = 0;
            this.cam.velLng = 0;
            this.cam.targetLat = pos.lat;
            this.cam.targetLng = pos.lng;
            this.cam.targetZoom = this._getTransitZoom(from, to, leg, this.tour.t);

            const pct = Math.min(100, ((this.tour.segIndex + 0.16 + 0.84 * this.tour.t) / totalUnits) * 100);
            this.tour.pausedProgress = pct;
            if (this.onTourUpdate) {
              this.onTourUpdate({
                state: this.tour.state,
                playing: true,
                paused: false,
                phase: 'transit',
                phaseChanged: false,
                stopIndex: this.tour.legIndex,
                legIndex: this.tour.legIndex,
                segIndex: this.tour.segIndex,
                totalStops: this.stops.length,
                progress: pct,
                phaseProgress: rawT,
                t: this.tour.t,
                stop: from,
                fromStop: from,
                toStop: to,
                segment: leg
              });
            }
            if (rawT >= 1) {
              const nextSegIdx = this.tour.segIndex + 1;
              if (leg.isReturnArc && nextSegIdx < this.segments.length) {
                this._enterTourTransit(nextSegIdx, now);
              } else {
                const toIdx = this.stops.findIndex((s) => s.key === to.key);
                this._enterTourStay(toIdx >= 0 ? toIdx : Math.min(this.stops.length - 1, this.tour.legIndex + 1), now, nextSegIdx);
              }
            }
          }
        }
      }

      // 2. Inertial coasting + smooth exponential camera easing
      if (!this.cam.dragging && !this.cam.pinching) {
        const minVel = 0.05 / Math.max(1, this.cam.zoom);
        if (Math.abs(this.cam.velLat) > minVel || Math.abs(this.cam.velLng) > minVel) {
          const nextLat = this.cam.lat + this.cam.velLat * dt;
          if (nextLat >= 78 || nextLat <= -78) {
            this.cam.lat = clamp(nextLat, -78, 78);
            this.cam.velLat = 0;
          } else {
            this.cam.lat = nextLat;
          }
          this.cam.lng += this.cam.velLng * dt;
          this.cam.targetLat = this.cam.lat;
          this.cam.targetLng = this.cam.lng;

          const decay = Math.pow(0.08, dt);
          this.cam.velLat *= decay;
          this.cam.velLng *= decay;
          if (Math.hypot(this.cam.velLat, this.cam.velLng) < minVel * 1.4) {
            this.cam.velLat = 0;
            this.cam.velLng = 0;
          }
        }

        const followRate = this.tour.state === 'playing' && this.tour.phase === 'transit' ? 10.5 : 5.0;
        const camEase = 1 - Math.exp(-followRate * dt);
        this.cam.lat += (this.cam.targetLat - this.cam.lat) * camEase;
        const dLng = ((((this.cam.targetLng - this.cam.lng + 540) % 360) + 360) % 360) - 180;
        this.cam.lng += dLng * camEase;
        this.cam.zoom += (this.cam.targetZoom - this.cam.zoom) * camEase;
      }

      // Recompute R after camera zoom settles for this frame
      const frameR = Math.min(w, h) * (mobile ? 0.39 : 0.36) * this.cam.zoom;

      // 3. Clear & Starfield (dark palettes)
      ctx.clearRect(0, 0, w, h);
      if (!isLight) {
        for (const s of STARS) {
          const tw = s.a * (0.7 + 0.3 * Math.sin(now * 0.0014 + s.x * 28));
          ctx.fillStyle = `rgba(243, 237, 226, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Atmospheric Halo
      const halo = ctx.createRadialGradient(cx, cy, frameR * 0.94, cx, cy, frameR * 1.18);
      halo.addColorStop(0, this._cssVar('--globe-halo'));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, frameR * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // 5. Clipped Globe Sphere: Ocean, Progressive Graticule, Continents, Night Lights, Rim
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, frameR, 0, Math.PI * 2);
      ctx.clip();

      const ocean = ctx.createRadialGradient(
        cx - frameR * 0.34,
        cy - frameR * 0.3,
        frameR * 0.08,
        cx,
        cy,
        frameR * 1.06
      );
      ocean.addColorStop(0, this._cssVar('--globe-ocean-1'));
      ocean.addColorStop(0.58, this._cssVar('--globe-ocean-2'));
      ocean.addColorStop(1, this._cssVar('--globe-ocean-3'));
      ctx.fillStyle = ocean;
      ctx.fillRect(0, 0, w, h);

      // 30° Global Graticule
      ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.14)' : 'rgba(243,237,226,0.065)';
      ctx.lineWidth = 0.7;
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        let on = false;
        for (let lng = -180; lng <= 180; lng += 6) {
          const p = this._projectRaw(lat, lng, 1, w, h, frameR, cyOffset);
          if (p.z > 0) {
            on ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy);
            on = true;
          } else {
            on = false;
          }
        }
        ctx.stroke();
      }
      for (let lng = -180; lng < 180; lng += 30) {
        ctx.beginPath();
        let on = false;
        for (let lat = -84; lat <= 84; lat += 6) {
          const p = this._projectRaw(lat, lng, 1, w, h, frameR, cyOffset);
          if (p.z > 0) {
            on ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy);
            on = true;
          } else {
            on = false;
          }
        }
        ctx.stroke();
      }

      // Progressive viewport-culled fine graticule (5° > 3.5x, 1° > 12x)
      if (this.cam.zoom > 3.5) {
        const visHalfDiag = Math.hypot(w * 0.5, h * 0.5);
        const visAngle = Math.min(Math.PI * 0.5, Math.asin(Math.min(1, visHalfDiag / Math.max(1, frameR))) + 0.045);
        const latSpan = Math.min(85, toDeg(visAngle) + (this.cam.zoom > 8 ? 2 : 5));
        const lngSpan = Math.min(180, latSpan / Math.max(0.2, Math.cos(toRad(this.cam.lat))) + (this.cam.zoom > 8 ? 2 : 5));

        const drawFineGraticule = (stepDeg, skipDivisor, alpha) => {
          if (alpha <= 0.002) return;
          ctx.strokeStyle = isLight
            ? `rgba(255,255,255,${alpha.toFixed(3)})`
            : `rgba(243,237,226,${alpha.toFixed(3)})`;
          ctx.lineWidth = stepDeg === 1 ? 0.5 : 0.6;

          const latStart = Math.max(-84, Math.floor((this.cam.lat - latSpan) / stepDeg) * stepDeg);
          const latEnd = Math.min(84, Math.ceil((this.cam.lat + latSpan) / stepDeg) * stepDeg);
          const lngStart = Math.floor((this.cam.lng - lngSpan) / stepDeg) * stepDeg;
          const lngEnd = Math.ceil((this.cam.lng + lngSpan) / stepDeg) * stepDeg;
          const segLng = Math.max(0.5, Math.min(4, (lngEnd - lngStart) / 14));
          const segLat = Math.max(0.5, Math.min(4, (latEnd - latStart) / 14));

          for (let lat = latStart; lat <= latEnd; lat += stepDeg) {
            if (Math.round(lat) % skipDivisor === 0) continue;
            ctx.beginPath();
            let on = false;
            for (let lng = lngStart; lng <= lngEnd + 0.001; lng += segLng) {
              const p = this._projectRaw(lat, lng, 1, w, h, frameR, cyOffset);
              if (p.z > 0) {
                on ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy);
                on = true;
              } else {
                on = false;
              }
            }
            ctx.stroke();
          }

          for (let lng = lngStart; lng <= lngEnd; lng += stepDeg) {
            if ((((Math.round(lng) % skipDivisor) + skipDivisor) % skipDivisor) === 0) continue;
            ctx.beginPath();
            let on = false;
            for (let lat = latStart; lat <= latEnd + 0.001; lat += segLat) {
              const p = this._projectRaw(lat, lng, 1, w, h, frameR, cyOffset);
              if (p.z > 0) {
                on ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy);
                on = true;
              } else {
                on = false;
              }
            }
            ctx.stroke();
          }
        };

        const alpha5 = Math.min(1, (this.cam.zoom - 3.5) / 3.5) * (isLight ? 0.11 : 0.055);
        drawFineGraticule(5, 30, alpha5);

        if (this.cam.zoom > 12) {
          const alpha1 = Math.min(1, (this.cam.zoom - 12) / 8) * (isLight ? 0.075 : 0.036);
          drawFineGraticule(1, 5, alpha1);
        }
      }

      // Continents
      ctx.fillStyle = this._cssVar('--globe-land');
      ctx.strokeStyle = this._cssVar('--globe-coast');
      ctx.lineWidth = 1.05;
      for (const poly of CONTINENTS) {
        const pts = poly.map(([lng, lat]) => this._projectRaw(lat, lng, 1, w, h, frameR, cyOffset));
        if (!pts.some((p) => p.z > -0.15)) continue;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          let sx = p.sx;
          let sy = p.sy;
          if (p.z < 0) {
            const dx = sx - cx;
            const dy = sy - cy;
            const d = Math.hypot(dx, dy) || 1;
            sx = cx + (dx / d) * frameR;
            sy = cy + (dy / d) * frameR;
          }
          i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Warm city lights on dark palettes
      if (!isLight) {
        for (const [lng, lat, wt] of NIGHT_LIGHTS) {
          const p = this._projectRaw(lat, lng, 1, w, h, frameR, cyOffset);
          if (p.z <= 0.05) continue;
          const gr = (3.5 + wt * 3.8) * Math.min(this.cam.zoom, 2);
          const g = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, gr);
          g.addColorStop(0, `rgba(245, 211, 132, ${(0.52 * p.z).toFixed(2)})`);
          g.addColorStop(1, 'rgba(245, 211, 132, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, gr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sphere shading rim
      const rim = ctx.createRadialGradient(cx, cy, frameR * 0.72, cx, cy, frameR);
      rim.addColorStop(0, 'rgba(0,0,0,0)');
      rim.addColorStop(1, isLight ? 'rgba(22, 34, 52, 0.22)' : 'rgba(223, 176, 99, 0.12)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, frameR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 6. 3D Great-Circle Route Arcs + Active Inked Transit Trail
      const dotAlt = 1.0015;
      const phase = (now * 0.00038) % 1;
      const modeColor = {
        flight: this._cssVar('--route-flight'),
        train: this._cssVar('--route-train'),
        car: this._cssVar('--route-car'),
        bus: this._cssVar('--route-bus'),
        local: this._cssVar('--route-local') || this._cssVar('--route-road')
      };

      let activeTransitMarker = null;

      for (let i = 0; i < this.segments.length; i++) {
        const leg = this.segments[i];
        const from = leg.fromStop || this.stops.find((s) => s.key === leg.fromKey);
        const to = leg.toStop || this.stops.find((s) => s.key === leg.toKey);
        if (!from || !to) continue;
        const color = modeColor[leg.mode] || modeColor.flight;
        const arcHeight =
          leg.mode === 'flight'
            ? 0.24
            : leg.mode === 'train'
              ? 0.055 / Math.min(2.5, Math.max(1, this.cam.zoom * 0.2))
              : leg.mode === 'local'
                ? 0.002 / Math.min(4, Math.max(1, this.cam.zoom * 0.25))
                : 0.004 / Math.min(4, Math.max(1, this.cam.zoom * 0.25));
        const steps = leg.km > 1500 ? 64 : leg.km > 400 ? 40 : 28;
        const isLiveTransit = this.tour.state !== 'idle' && this.tour.phase === 'transit' && i === this.tour.segIndex;

        ctx.save();
        ctx.beginPath();
        let on = false;
        let bead = null;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const pos = slerpLatLng(from, to, t);
          const alt = dotAlt + arcHeight * Math.sin(Math.PI * t);
          const p = this._projectRaw(pos.lat, pos.lng, alt, w, h, frameR, cyOffset);
          const occluded = p.z < 0 && Math.hypot(p.sx - cx, p.sy - cy) < frameR * 0.985;
          if (!occluded) {
            on ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy);
            on = true;
          } else {
            on = false;
          }
          if (!leg.isReturnArc && this.tour.state === 'idle' && Math.abs(t - ((phase + i * 0.17) % 1)) < 0.032 && !occluded) {
            bead = p;
          }
        }
        ctx.strokeStyle = color;
        if (leg.isReturnArc) {
          ctx.setLineDash([5, 5]);
          ctx.globalAlpha = isLiveTransit ? 0.3 : 0.62;
          ctx.lineWidth = 1.6;
        } else {
          ctx.setLineDash([]);
          ctx.globalAlpha = isLiveTransit ? 0.34 : 1.0;
          ctx.lineWidth = leg.mode === 'flight' ? 2.5 : 2.1;
        }
        ctx.shadowColor = color;
        ctx.shadowBlur = isLight ? 4 : 10;
        ctx.stroke();

        // Active inked trail [0 -> tour.t] + elevated vehicle coordinates
        if (isLiveTransit) {
          const trailSteps = Math.max(2, Math.ceil(steps * this.tour.t));
          ctx.beginPath();
          let trailOn = false;
          for (let s = 0; s <= trailSteps; s++) {
            const t = Math.min(this.tour.t, (s / trailSteps) * this.tour.t);
            const pos = slerpLatLng(from, to, t);
            const alt = dotAlt + arcHeight * Math.sin(Math.PI * t);
            const p = this._projectRaw(pos.lat, pos.lng, alt, w, h, frameR, cyOffset);
            const occluded = p.z < 0 && Math.hypot(p.sx - cx, p.sy - cy) < frameR * 0.985;
            if (!occluded) {
              trailOn ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy);
              trailOn = true;
            } else {
              trailOn = false;
            }
          }
          ctx.setLineDash([]);
          ctx.globalAlpha = 1.0;
          ctx.lineWidth = 3.4;
          ctx.shadowColor = color;
          ctx.shadowBlur = isLight ? 8 : 16;
          ctx.stroke();

          const tNow = this.tour.t;
          const posNow = slerpLatLng(from, to, tNow);
          const altNow = dotAlt + arcHeight * Math.sin(Math.PI * tNow);
          const pNow = this._projectRaw(posNow.lat, posNow.lng, altNow, w, h, frameR, cyOffset);

          const t0 = tNow > 0.985 ? Math.max(0, tNow - 0.015) : tNow;
          const t1 = tNow > 0.985 ? tNow : Math.min(1, tNow + 0.015);
          const pos0 = slerpLatLng(from, to, t0);
          const pos1 = slerpLatLng(from, to, t1);
          const p0 = this._projectRaw(pos0.lat, pos0.lng, dotAlt + arcHeight * Math.sin(Math.PI * t0), w, h, frameR, cyOffset);
          const p1 = this._projectRaw(pos1.lat, pos1.lng, dotAlt + arcHeight * Math.sin(Math.PI * t1), w, h, frameR, cyOffset);

          const occludedNow = pNow.z < 0 && Math.hypot(pNow.sx - cx, pNow.sy - cy) < frameR * 0.985;
          if (!occludedNow) {
            activeTransitMarker = { pNow, p0, p1, mode: leg.mode, color };
          }
        } else if (bead) {
          ctx.fillStyle = isLight ? '#162234' : '#ffffff';
          ctx.beginPath();
          ctx.arc(bead.sx, bead.sy, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 7. Position elevated GPU-accelerated #tour-vehicle medallion (z-index: 26)
      if (this.vehicleEl) {
        if (activeTransitMarker) {
          const vx = activeTransitMarker.pNow.sx;
          const vy = activeTransitMarker.pNow.sy;
          const dx = activeTransitMarker.p1.sx - activeTransitMarker.p0.sx;
          const dy = activeTransitMarker.p1.sy - activeTransitMarker.p0.sy;
          const angleDeg = toDeg(Math.atan2(dy, dx));
          this.vehicleEl.style.display = 'block';
          this.vehicleEl.style.transform = `translate3d(${vx.toFixed(2)}px, ${vy.toFixed(2)}px, 0) translate(-50%, -50%)`;

          if (this.vehicleEl._iconEl) {
            if (activeTransitMarker.mode === 'flight') {
              this.vehicleEl._iconEl.style.transform = `rotate(${(angleDeg + 45).toFixed(1)}deg)`;
            } else {
              const flipX = dx < -0.5 ? -1 : 1;
              const tiltDeg = clamp(toDeg(Math.atan2(dy, Math.max(1, Math.abs(dx)))), -14, 14);
              this.vehicleEl._iconEl.style.transform = `scaleX(${flipX}) rotate(${tiltDeg.toFixed(1)}deg)`;
              if (this.vehicleEl._chevEl) {
                this.vehicleEl._chevEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
              }
            }
          }
        } else {
          this.vehicleEl.style.display = 'none';
        }
      }

      // 8. Ground Dots + C1 Elliptical Spring-Force Anti-Collision Pin Layout
      const accent = this._cssVar('--accent');
      const inkPrimary = this._cssVar('--ink-primary');
      const nodes = [];

      for (let idx = 0; idx < this.stops.length; idx++) {
        const s = this.stops[idx];
        const p = this._projectRaw(s.lat, s.lng, dotAlt, w, h, frameR, cyOffset);
        const pin = this.pinMap.get(s.key);
        if (p.z > 0.08) {
          const isAct = s.key === this.activeStopKey;
          ctx.save();
          ctx.fillStyle = isAct ? accent : inkPrimary;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, isAct ? 4.8 : 3.4, 0, Math.PI * 2);
          ctx.fill();
          if (isAct) {
            const rr = 6 + ((now * 0.022) % 18);
            ctx.strokeStyle = accent;
            ctx.globalAlpha = Math.max(0, 1 - (rr - 6) / 18) * 0.7;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, rr, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();

          if (pin) {
            if (!this.pinMotion.has(s.key)) {
              this.pinMotion.set(s.key, {
                dx: 0,
                dy: -26,
                vx: 0,
                vy: 0,
                scale: isAct ? 1.06 : 1.0,
                compact: false
              });
            }
            nodes.push({ stop: s, idx, p, pin, isAct, motion: this.pinMotion.get(s.key) });
          }
        } else if (pin) {
          pin.style.display = 'none';
        }
      }

      if (nodes.length === 0) return;

      // Priority: Active stop first, then front-most z
      nodes.sort((a, b) => (b.isAct - a.isAct) || (b.p.z - a.p.z));

      // Hysteresis-stabilized compact mode (24px collapse / 46px expand)
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.isAct) {
          n.motion.compact = false;
        } else {
          let minDist = Infinity;
          for (let j = 0; j < i; j++) {
            const d = Math.hypot(n.p.sx - nodes[j].p.sx, n.p.sy - nodes[j].p.sy);
            if (d < minDist) minDist = d;
          }
          if (n.motion.compact && minDist > 46) n.motion.compact = false;
          else if (!n.motion.compact && minDist < 24) n.motion.compact = true;
        }
        const fullDims = this.pinDims.get(n.stop.key) || { w: 96, h: 32 };
        n.bw = n.motion.compact ? 26 : fullDims.w;
        n.bh = n.motion.compact ? 26 : fullDims.h;
        n.tx = n.p.sx;
        n.ty = n.p.sy - (n.motion.compact ? 18 : 28);
      }

      const safeTop = mobile ? 108 : 78;
      const safeBottom = mobile ? h - 170 : h - 88;
      const safeLeft = mobile ? 10 : 14;
      const safeRight = mobile ? w - 10 : w - 14;

      // True C1-continuous elliptical repulsion solver (8 iterations)
      for (let iter = 0; iter < 8; iter++) {
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i];
            const b = nodes[j];
            const pad = a.motion.compact && b.motion.compact ? 5 : 8;
            const rxSum = (a.bw + b.bw) * 0.5 + pad;
            const rySum = (a.bh + b.bh) * 0.5 + pad;
            const nx = (b.tx - a.tx) / rxSum;
            const ny = (b.ty - a.ty) / rySum;
            const d = Math.hypot(nx, ny);

            if (d < 1.0) {
              let ux, uy;
              if (d < 0.001) {
                const ang = (b.idx - a.idx) * 1.15;
                ux = Math.cos(ang);
                uy = Math.sin(ang);
              } else {
                ux = nx / d;
                uy = ny / d;
              }
              const mag = (1 - d) * 0.58;
              const pushX = ux * mag * rxSum;
              const pushY = uy * mag * rySum;
              const wA = a.isAct ? 0.14 : 0.45;
              const wB = 1 - wA;
              a.tx -= pushX * wA;
              a.ty -= pushY * wA;
              b.tx += pushX * wB;
              b.ty += pushY * wB;
            }
          }
        }

        // 36px circular obstacle repulsion around live transit vehicle
        if (activeTransitMarker) {
          const vx = activeTransitMarker.pNow.sx;
          const vy = activeTransitMarker.pNow.sy;
          for (const n of nodes) {
            const rxSum = n.bw * 0.5 + 36;
            const rySum = n.bh * 0.5 + 36;
            const nx = (n.tx - vx) / rxSum;
            const ny = (n.ty - vy) / rySum;
            const d = Math.hypot(nx, ny);
            if (d < 1.0) {
              let ux, uy;
              if (d < 0.001) {
                const ang = (n.idx + 1) * 1.15;
                ux = Math.cos(ang);
                uy = Math.sin(ang);
              } else {
                ux = nx / d;
                uy = ny / d;
              }
              const mag = (1 - d) * 0.72;
              n.tx += ux * mag * rxSum;
              n.ty += uy * mag * rySum;
            }
          }
        }

        // Soft viewport clamp & leash back to geographic anchor
        for (const n of nodes) {
          const odx = n.tx - n.p.sx;
          const ody = n.ty - n.p.sy;
          const dist = Math.hypot(odx, ody);
          const maxLeash = n.motion.compact ? 42 : 88;
          if (dist > maxLeash) {
            const s = maxLeash / dist;
            n.tx = n.p.sx + odx * s;
            n.ty = n.p.sy + ody * s;
          }
          const halfW = n.bw * 0.5;
          const halfH = n.bh * 0.5;
          n.tx = clamp(n.tx, safeLeft + halfW, Math.max(safeLeft + halfW, safeRight - halfW));
          n.ty = clamp(n.ty, safeTop + halfH, Math.max(safeTop + halfH, safeBottom - halfH));
        }
      }

      // Critically damped spring on relative offset (dx, dy) + GPU translate3d + curved leaders
      const stiffness = 140;
      const damping = 22;
      const subSteps = dt > 0.018 ? 2 : 1;
      const hdt = dt / subSteps;
      const scaleEase = 1 - Math.exp(-14 * dt);

      for (const n of nodes) {
        const m = n.motion;
        const targetDx = n.tx - n.p.sx;
        const targetDy = n.ty - n.p.sy;

        for (let step = 0; step < subSteps; step++) {
          const ax = (targetDx - m.dx) * stiffness - m.vx * damping;
          const ay = (targetDy - m.dy) * stiffness - m.vy * damping;
          m.vx += ax * hdt;
          m.vy += ay * hdt;
          m.dx += m.vx * hdt;
          m.dy += m.vy * hdt;
        }

        const targetScale = n.isAct ? 1.06 : (m.compact ? 0.94 : 1.0);
        m.scale += (targetScale - m.scale) * scaleEase;

        const rx = n.p.sx + m.dx;
        const ry = n.p.sy + m.dy;

        n.pin.classList.toggle('compact', m.compact);
        n.pin.style.display = 'block';
        n.pin.style.transform = `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0) translate(-50%, -50%) scale(${m.scale.toFixed(3)})`;
        n.pin.style.opacity = Math.min(1, n.p.z * 2.3).toFixed(2);

        const offDist = Math.hypot(m.dx, m.dy);
        if (offDist > 18) {
          const alpha = Math.min(0.5, (offDist - 18) / 34) * Math.min(1, n.p.z * 2);
          const mx = (n.p.sx + rx) * 0.5;
          const my = (n.p.sy + ry) * 0.5 - Math.min(8, offDist * 0.12);
          ctx.save();
          ctx.strokeStyle = n.isAct ? accent : (isLight ? '#162234' : '#f3ede2');
          ctx.globalAlpha = alpha;
          ctx.lineWidth = n.isAct ? 1.4 : 1.05;
          ctx.beginPath();
          ctx.moveTo(n.p.sx, n.p.sy);
          ctx.quadraticCurveTo(mx, my, rx, ry);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // -----------------------------------------------------------------------
    // POINTER, MULTI-TOUCH PINCH, DOUBLE-TAP, WHEEL & PICK EVENTS
    // -----------------------------------------------------------------------
    _isGlobeGestureTarget(target) {
      return target === this.canvas || Boolean(this.pinsLayer && this.pinsLayer.contains(target));
    }

    _getTwoPointers() {
      const pts = Array.from(this.activePointers.values());
      return [pts[0], pts[1]];
    }

    _bindEvents() {
      const preventGesture = (e) => e.preventDefault();
      this._onGesturePrevent = preventGesture;
      ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
        this.stageEl.addEventListener(ev, preventGesture, { passive: false });
      });

      this._onTouchMove = (e) => {
        if (this._isGlobeGestureTarget(e.target) && e.touches && e.touches.length >= 2) {
          e.preventDefault();
        }
      };
      this.stageEl.addEventListener('touchmove', this._onTouchMove, { passive: false });

      this._onPointerDown = (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!this._isGlobeGestureTarget(e.target)) {
          this.lastTapTime = 0;
          return;
        }
        if (e.target === this.canvas) {
          try { this.stageEl.setPointerCapture(e.pointerId); } catch (_) {}
        }

        const now = performance.now();
        this.cam.velLat = 0;
        this.cam.velLng = 0;
        this.cam.lastMoveTime = now;

        this.activePointers.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
          target: e.target
        });

        if (this.activePointers.size === 1) {
          this.hadPinchInGesture = false;
          this.cam.dragging = true;
          this.cam.pinching = false;
          this.cam.lastX = e.clientX;
          this.cam.lastY = e.clientY;

          // Double-tap zoom on globe canvas only (disabled while in pickMode)
          if (e.target === this.canvas && !this.pickMode) {
            if (now - this.lastTapTime < 300 && Math.hypot(e.clientX - this.lastTapPos.x, e.clientY - this.lastTapPos.y) < 32) {
              this.cam.targetZoom = Math.min(MAX_ZOOM, this.cam.targetZoom * 1.65);
              this.lastTapTime = 0;
            } else {
              this.lastTapTime = now;
              this.lastTapPos = { x: e.clientX, y: e.clientY };
            }
          } else {
            this.lastTapTime = 0;
          }
        } else if (this.activePointers.size >= 2) {
          if (this.tour.state === 'playing') this.pauseTour('user-gesture');
          this.hadPinchInGesture = true;
          this.cam.dragging = false;
          this.cam.pinching = true;
          this.lastGestureSuppressTime = now;
          for (const pid of this.activePointers.keys()) {
            try { this.stageEl.setPointerCapture(pid); } catch (_) {}
          }
          const [p1, p2] = this._getTwoPointers();
          this.prevPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
          this.prevPinchMid = { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };
        }
      };

      this._onPointerMove = (e) => {
        const ptr = this.activePointers.get(e.pointerId);
        if (!ptr) return;

        ptr.x = e.clientX;
        ptr.y = e.clientY;
        if (!ptr.moved && Math.hypot(e.clientX - ptr.startX, e.clientY - ptr.startY) > 6) {
          ptr.moved = true;
          if (this.tour.state === 'playing') this.pauseTour('user-gesture');
          this.lastGestureSuppressTime = performance.now();
          try { this.stageEl.setPointerCapture(e.pointerId); } catch (_) {}
        }

        if (this.activePointers.size >= 2) {
          this.cam.velLat = 0;
          this.cam.velLng = 0;
          this.lastGestureSuppressTime = performance.now();
          const [p1, p2] = this._getTwoPointers();
          const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
          const mid = { x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 };

          if (this.prevPinchDist > 0) {
            const ratio = dist / this.prevPinchDist;
            this.cam.zoom = clamp(this.cam.zoom * ratio, MIN_ZOOM, MAX_ZOOM);
            this.cam.targetZoom = this.cam.zoom;
          }
          if (this.prevPinchMid) {
            const dx = mid.x - this.prevPinchMid.x;
            const dy = mid.y - this.prevPinchMid.y;
            const sens = 0.34 / Math.max(0.75, this.cam.zoom);
            this.cam.lng -= dx * sens;
            this.cam.lat = clamp(this.cam.lat + dy * sens, -78, 78);
            this.cam.targetLat = this.cam.lat;
            this.cam.targetLng = this.cam.lng;
          }
          this.prevPinchDist = dist;
          this.prevPinchMid = mid;
        } else if (this.activePointers.size === 1 && this.cam.dragging) {
          const now = performance.now();
          const moveDt = clamp((now - this.cam.lastMoveTime) / 1000, 0.004, 0.05);
          const dx = e.clientX - this.cam.lastX;
          const dy = e.clientY - this.cam.lastY;
          this.cam.lastX = e.clientX;
          this.cam.lastY = e.clientY;
          this.cam.lastMoveTime = now;

          const sens = 0.34 / Math.max(0.75, this.cam.zoom);
          const dLng = -dx * sens;
          const dLat = dy * sens;
          this.cam.lng += dLng;
          this.cam.lat = clamp(this.cam.lat + dLat, -78, 78);
          this.cam.targetLat = this.cam.lat;
          this.cam.targetLng = this.cam.lng;

          const instVelLng = dLng / moveDt;
          const instVelLat = dLat / moveDt;
          this.cam.velLng = this.cam.velLng * 0.45 + instVelLng * 0.55;
          this.cam.velLat = this.cam.velLat * 0.45 + instVelLat * 0.55;
        }
      };

      this._onPointerRelease = (e) => {
        if (!this.activePointers.has(e.pointerId)) return;
        const ptr = this.activePointers.get(e.pointerId);
        const wasSingleTapPick =
          this.pickMode &&
          e.type === 'pointerup' &&
          this.activePointers.size === 1 &&
          !this.hadPinchInGesture &&
          !ptr.moved &&
          !this.cam.pinching;

        if (ptr.moved || this.cam.pinching) {
          this.lastGestureSuppressTime = performance.now();
        }
        this.activePointers.delete(e.pointerId);

        if (this.activePointers.size === 1) {
          const [remaining] = this.activePointers.values();
          this.cam.lastX = remaining.x;
          this.cam.lastY = remaining.y;
          this.cam.lastMoveTime = performance.now();
          this.cam.velLat = 0;
          this.cam.velLng = 0;
          this.cam.dragging = true;
          this.cam.pinching = false;
          this.prevPinchDist = 0;
          this.prevPinchMid = null;
        } else if (this.activePointers.size === 0) {
          if (this.cam.pinching || performance.now() - this.cam.lastMoveTime > 75) {
            this.cam.velLat = 0;
            this.cam.velLng = 0;
          } else {
            const zScale = Math.max(0.75, this.cam.zoom);
            const maxVelLat = 240 / zScale;
            const maxVelLng = 360 / zScale;
            this.cam.velLat = clamp(this.cam.velLat, -maxVelLat, maxVelLat);
            this.cam.velLng = clamp(this.cam.velLng, -maxVelLng, maxVelLng);
          }
          this.cam.dragging = false;
          this.cam.pinching = false;
          this.prevPinchDist = 0;
          this.prevPinchMid = null;
          this.hadPinchInGesture = false;

          if (wasSingleTapPick && this.onPickCoords) {
            const rect = (this.stageEl || this.canvas).getBoundingClientRect();
            const sx = e.clientX - rect.left;
            const sy = e.clientY - rect.top;
            const coords = this.screenToLatLng(sx, sy);
            if (coords) {
              if (this.tour.state === 'playing') this.pauseTour('user-gesture');
              this.onPickCoords({
                lat: Number(coords.lat.toFixed(6)),
                lng: Number(coords.lng.toFixed(6))
              });
            }
          }
        }
      };

      this._onWheel = (e) => {
        e.preventDefault();
        this.cam.targetZoom = clamp(
          this.cam.targetZoom * (e.deltaY < 0 ? 1.13 : 0.88),
          MIN_ZOOM,
          MAX_ZOOM
        );
      };

      this._onResize = () => this.resize();

      const winTarget = typeof window !== 'undefined' && typeof window.addEventListener === 'function'
        ? window
        : (typeof globalScope.addEventListener === 'function' ? globalScope : null);
      this._winTarget = winTarget;

      this.stageEl.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      if (winTarget) {
        winTarget.addEventListener('pointermove', this._onPointerMove);
        winTarget.addEventListener('pointerup', this._onPointerRelease);
        winTarget.addEventListener('pointercancel', this._onPointerRelease);
        winTarget.addEventListener('resize', this._onResize);
      }
    }

    destroy() {
      if (this.destroyed) return;
      this.stopTour('destroy');
      this.destroyed = true;
      if (this.rafId) {
        globalScope.cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }

      ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
        this.stageEl.removeEventListener(ev, this._onGesturePrevent);
      });
      this.stageEl.removeEventListener('touchmove', this._onTouchMove);
      this.stageEl.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('wheel', this._onWheel);
      if (this._winTarget) {
        this._winTarget.removeEventListener('pointermove', this._onPointerMove);
        this._winTarget.removeEventListener('pointerup', this._onPointerRelease);
        this._winTarget.removeEventListener('pointercancel', this._onPointerRelease);
        this._winTarget.removeEventListener('resize', this._onResize);
      }

      this.pickMode = false;
      if (this.stageEl && this.stageEl.classList) {
        this.stageEl.classList.remove('is-pick-mode');
      }
      if (this.canvas && this.canvas.style) {
        this.canvas.style.cursor = '';
      }
      if (this.pinsLayer) {
        this.pinsLayer.innerHTML = '';
        this.pinsLayer.style.pointerEvents = '';
      }
      if (this.vehicleEl) {
        this.vehicleEl.style.display = 'none';
        this.vehicleEl._iconEl = null;
        this.vehicleEl._chevEl = null;
      }
      this.onSelectStop = null;
      this.onPickCoords = null;
      this.onTourUpdate = null;
      this.onTourStop = null;
      this.ctx = null;
      this.pinMap.clear();
      this.pinDims.clear();
      this.pinMotion.clear();
      this.activePointers.clear();
    }
  }

  function createGlobeView(options) {
    return new GlobeViewController(options);
  }

  globalScope.ViajeGlobeView = {
    MIN_ZOOM,
    MAX_ZOOM,
    CONTINENTS,
    NIGHT_LIGHTS,
    VEHICLE_ICONS,
    MODE_LABELS,
    GlobeViewController,
    createGlobeView,
    haversineKm,
    slerpLatLng
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
