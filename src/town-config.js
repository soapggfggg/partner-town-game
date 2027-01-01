// Shared static configuration for the town. Plain data, no imports.
//
// Conventions
// - Units are metres. +x = east, +z = south, +y = up (Three.js right-handed).
// - rotationY is in radians. 0 faces south (+z); forward = (sin r, 0, cos r).
// - position is the centre of the footprint at ground level.
// - footprint.width is along local x, footprint.depth along local z,
//   both before rotationY is applied.
// - Colours are sRGB hex numbers, usable directly in new THREE.Color(hex).

const FACE_SOUTH = 0;
const FACE_EAST = Math.PI / 2;
const FACE_NORTH = Math.PI;
const FACE_WEST = -Math.PI / 2;

function deepFreeze(value) {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const TOWN_CONFIG = deepFreeze({
  version: 1,

  // West end of the red bridge, both players looking east across it.
  spawn: {
    position: { x: -14, y: 0, z: 0 },
    rotationY: FACE_EAST,
    players: [
      { x: -14, y: 0, z: -1 },
      { x: -14, y: 0, z: 1 }
    ]
  },

  places: {
    // West bank: food street, shop fronts facing the river.
    cafe: {
      label: 'Cafe',
      position: { x: -34, y: 0, z: -20 },
      rotationY: FACE_EAST,
      footprint: { width: 10, depth: 9 },
      storeys: 1
    },
    pizzaStore: {
      label: 'Pizza Store',
      position: { x: -34, y: 0, z: 0 },
      rotationY: FACE_EAST,
      footprint: { width: 10, depth: 9 },
      storeys: 1
    },
    restaurant: {
      label: 'Restaurant',
      position: { x: -34, y: 0, z: 20 },
      rotationY: FACE_EAST,
      footprint: { width: 12, depth: 10 },
      storeys: 1
    },
    hotel: {
      label: 'Hotel',
      position: { x: -36, y: 0, z: -50 },
      rotationY: FACE_EAST,
      footprint: { width: 18, depth: 14 },
      storeys: 3
    },

    // East bank: homes and school, facing the river.
    houseA: {
      label: 'House A',
      position: { x: 34, y: 0, z: 14 },
      rotationY: FACE_WEST,
      footprint: { width: 9, depth: 8 },
      storeys: 2
    },
    houseB: {
      label: 'House B',
      position: { x: 34, y: 0, z: 30 },
      rotationY: FACE_WEST,
      footprint: { width: 9, depth: 8 },
      storeys: 2
    },
    school: {
      label: 'School',
      position: { x: 44, y: 0, z: -26 },
      rotationY: FACE_WEST,
      footprint: { width: 30, depth: 14 },
      storeys: 2
    },

    // South: transport on the west bank, forest on the east bank.
    station: {
      label: 'Station',
      position: { x: -30, y: 0, z: 66 },
      rotationY: FACE_NORTH,
      footprint: { width: 20, depth: 10 },
      storeys: 1
    },
    busStand: {
      label: 'Bus Stand',
      position: { x: -27, y: 0, z: 48 },
      rotationY: FACE_EAST,
      footprint: { width: 5, depth: 2 },
      storeys: 1
    }
  },

  spots: {
    // Two seats side by side, looking west to the river.
    forestSit: {
      label: 'Forest Sit Spot',
      position: { x: 30, y: 0, z: 62 },
      rotationY: FACE_WEST,
      radius: 3,
      seats: [
        { x: 30, y: 0, z: 61.5 },
        { x: 30, y: 0, z: 62.5 }
      ]
    },
    // North edge, 18 m above town level, looking south over the town.
    mountainViewpoint: {
      label: 'Mountain Viewpoint',
      position: { x: 30, y: 18, z: -100 },
      rotationY: FACE_SOUTH,
      radius: 5
    }
  },

  river: {
    width: 12,
    waterLevel: -1.2,
    bedDepth: -2.4,
    flowSpeed: 0.6,
    // Ordered north to south in flow direction. y is the water surface.
    // The points around z = 0 are straight so the bridge crosses at 90 degrees.
    path: [
      { x: 6, y: -1.2, z: -130 },
      { x: 10, y: -1.2, z: -95 },
      { x: 4, y: -1.2, z: -60 },
      { x: -2, y: -1.2, z: -30 },
      { x: 0, y: -1.2, z: -10 },
      { x: 0, y: -1.2, z: 0 },
      { x: 0, y: -1.2, z: 10 },
      { x: 3, y: -1.2, z: 30 },
      { x: -4, y: -1.2, z: 60 },
      { x: -9, y: -1.2, z: 95 },
      { x: -6, y: -1.2, z: 130 }
    ]
  },

  // Spans west to east along world x; start and end are the walkable deck ends.
  redBridge: {
    label: 'Red Bridge',
    position: { x: 0, y: 0, z: 0 },
    rotationY: 0,
    length: 18,
    width: 4,
    archHeight: 1.6,
    start: { x: -9, y: 0, z: 0 },
    end: { x: 9, y: 0, z: 0 }
  },

  palette: {
    sakura: {
      light: 0xffe3ec,
      base: 0xf9bfd0,
      deep: 0xe88fac,
      trunk: 0x6b4a3f
    },
    river: {
      shallow: 0x9fd8d6,
      base: 0x5fb0bf,
      deep: 0x2f7488,
      foam: 0xf2fbfa
    },
    roofs: {
      slate: 0x4a5664,
      indigo: 0x3e4f78,
      terracotta: 0xb5604a,
      moss: 0x66765a
    },
    grass: {
      light: 0xb5d68a,
      base: 0x86b866,
      deep: 0x55874b
    },
    bridge: {
      red: 0xc8392f,
      shadow: 0x8a2622
    }
  },

  performance: {
    defaultMode: 'smooth',
    targetRamMB: 700,
    targetRamRangeMB: { min: 600, max: 800 },
    hardCapRamMB: 1024,
    maxDrawCalls: 120,
    pixelRatioCap: 1.5
  }
});
