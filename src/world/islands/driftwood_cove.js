// Driftwood Cove layout. Units are metres; x = east, z = south (towards the camera), water at y = 0.
// The camera looks north over the cove. (Casper 9 Nov: no cliff wall at the back any more; open sea
// all round so the island can grow in every direction.) A golden
// beach crescent, the long patched pier running south into deep water.
// Tweak placement here; nothing else needs to change.
// A ring of habitat circles all round the island (the 360° sea, Casper 9 Nov).
const ring = (radius, n, r, phase = 0) => Array.from({ length: n }, (_, i) => {
  const a = phase + (i / n) * Math.PI * 2;
  return { x: Math.round(Math.sin(a) * radius * 10) / 10, z: Math.round(Math.cos(a) * radius * 10) / 10, r };
});

export const driftwoodCove = {
  id: 'driftwood_cove',
  size: 150,               // terrain mesh extent (square)
  resolution: 220,         // terrain grid segments per side
  seabed: { depth: 14, fall: 11 }, // max depth and how fast it drops off the shore

  // Land shapes, merged with a smooth max. top = height of the shape's interior,
  // edge = metres over which it falls to the shore, rough = noise amplitude on top.
  // `plot`: the shape only exists once that plot is owned (master prompt 4.6). No plot = backdrop.
  shapes: [
    { id: 'islet', x: -9.5, z: 12.5, rx: 2.1, rz: 1.6, rot: 0.4, top: 0.7, edge: 1.4, rough: 0.35, rocky: true },
    { id: 'sandbar', plot: 'sandbar', x: 1.5, z: -2.0, rx: 5.2, rz: 4.3, rot: 0.1, top: 0.85, edge: 3.0, rough: 0.1 },
    { id: 'sandbar_knoll', plot: 'sandbar', x: 1.5, z: -7.2, rx: 5.2, rz: 2.3, rot: 0.08, top: 1.35, edge: 2.4, rough: 0.12 },
    { id: 'palm_spit', plot: 'palm_spit', x: 12.5, z: -3.6, rx: 10.0, rz: 5.2, rot: 0.25, top: 1.0, edge: 3.5, rough: 0.1 },
    { id: 'wreck_beach', plot: 'wreck_beach', x: -8.5, z: -6.0, rx: 10.1, rz: 6.5, rot: -0.15, top: 0.95, edge: 4.0, rough: 0.12 },
    { id: 'tidepool_shelf', plot: 'tidepool_shelf', x: -15.0, z: 0.5, rx: 8.5, rz: 6.8, rot: -0.35, top: 1.2, edge: 2.8, rough: 0.45, rocky: true },
    { id: 'basalt_cliff', plot: 'basalt_cliff', x: 6.0, z: -10.5, rx: 9.4, rz: 5.7, rot: 0.05, top: 1.7, edge: 2.2, rough: 0.35, rocky: true },
    { id: 'kelp_shallows', plot: 'kelp_shallows', x: -6.5, z: 10.0, rx: 7.8, rz: 5.7, rot: 0.1, top: -0.55, edge: 3.0, rough: 0.1 },
    { id: 'mooring_deep', plot: 'mooring_deep', x: 12.0, z: 11.0, rx: 4.4, rz: 4.7, rot: 0.5, top: 0.9, edge: 1.8, rough: 0.3, rocky: true },
    // Fishing grounds' seabed (grounds below): shoals that lift the sea floor so coral, wrecks and
    // sand show through clear water. Always there, never dry land.
    { id: 'shoal_coral', x: 12, z: 37, rx: 10, rz: 8, rot: 0.3, top: -1.7, edge: 6, rough: 0.35 },
    { id: 'shoal_brig', x: -27, z: 30, rx: 9, rz: 7, rot: -0.4, top: -3.0, edge: 6, rough: 0.25 },
    { id: 'shoal_kelp', x: -47, z: -14, rx: 10, rz: 9, rot: 0.2, top: -3.6, edge: 7, rough: 0.3 },
    { id: 'shoal_arch', x: 4, z: -42, rx: 8, rz: 6, rot: 0.15, top: -3.0, edge: 6, rough: 0.3 },
    { id: 'shoal_golden', x: 51, z: -38, rx: 10, rz: 8, rot: -0.3, top: -1.3, edge: 6, rough: 0.15 },
    // The outer ring (Casper: "upgrade 360, lots of room per upgrade for machines and fishers").
    // East: Sunset Dunes, a long golden beach with a palm-topped dune crest.
    { id: 'sunset_dunes', plot: 'sunset_dunes', x: 35.6, z: -1.1, rx: 14.9, rz: 10.1, rot: 0.15, top: 1.05, edge: 3.6, rough: 0.16 },
    { id: 'sunset_dunes_crest', plot: 'sunset_dunes', x: 40.2, z: -6.3, rx: 6.8, rz: 4.1, rot: 0.3, top: 2.3, edge: 3.0, rough: 0.25 },
    // West: Gull Headland, a high grassy rock shoulder past the west cliffs.
    { id: 'gull_headland', plot: 'gull_headland', x: -40.2, z: 5.8, rx: 12.8, rz: 10.8, rot: -0.3, top: 1.7, edge: 2.6, rough: 0.3, rocky: true },
    { id: 'gull_headland_knoll', plot: 'gull_headland', x: -45.4, z: 0.6, rx: 5.4, rz: 4.6, rot: 0.2, top: 3.0, edge: 2.4, rough: 0.4, rocky: true },
    // Land to build on (Casper 10 Nov: "the islands you buy aren't big enough, it doesn't feel like
    // real world building, the player can't run around in the end game"). Seven broad stretches that
    // fill in between the first plots and push the coast out north, east and west, until the whole
    // cove is one big island you can run across and build on freely.
    { id: 'driftwood_flats', plot: 'driftwood_flats', x: 1.0, z: -10.0, rx: 17.0, rz: 10.0, rot: 0.05, top: 0.95, edge: 3.4, rough: 0.08 },
    { id: 'east_strand', plot: 'east_strand', x: 22.5, z: -8.0, rx: 13.0, rz: 10.0, rot: 0.2, top: 1.0, edge: 3.4, rough: 0.1 },
    { id: 'west_strand', plot: 'west_strand', x: -24.0, z: -8.5, rx: 14.0, rz: 10.5, rot: -0.2, top: 1.05, edge: 3.4, rough: 0.12 },
    { id: 'high_meadow', plot: 'high_meadow', x: 0.0, z: -24.5, rx: 30.0, rz: 11.0, rot: 0.0, top: 1.7, edge: 3.6, rough: 0.2 },
    { id: 'east_meadow', plot: 'east_meadow', x: 30.0, z: -20.5, rx: 15.0, rz: 9.0, rot: 0.25, top: 1.5, edge: 3.4, rough: 0.18 },
    { id: 'west_meadow', plot: 'west_meadow', x: -26.5, z: -22.5, rx: 14.5, rz: 10.0, rot: -0.2, top: 1.6, edge: 3.4, rough: 0.2 },
    { id: 'kings_shelf', plot: 'kings_shelf', x: -16.0, z: -37.0, rx: 20.0, rz: 7.5, rot: 0.05, top: 2.2, edge: 3.2, rough: 0.25 },
    // South: Lantern Atoll, a palm ring far out past the Old Mooring, lit at night.
    { id: 'lantern_atoll', plot: 'lantern_atoll', x: 31.0, z: 25.3, rx: 11.5, rz: 8.8, rot: 0.4, top: 0.9, edge: 3.8, rough: 0.1 },
  ],

  // Plots: where the dressing model (D's plot_<id>, origin at the plot centre on the ground, +Z
  // seaward) goes. NB: a terrain shape's `rot` turns the opposite way to a model's rotation.y, so a
  // plot's dressing rot is about minus its shape's rot (checked per plot: nothing stands in the water), and the build spots each plot adds. Day one owns only the sandbar.
  plots: {
    sandbar: { x: 1.5, z: -2.0, rot: 0, spots: [{ x: 4.1, z: -3.6, rot: -0.35 }, { x: -1.2, z: 0.2, rot: 0.3 }] },
    palm_spit: { model: 'plot_palm_spit', x: 11.5, z: -3.0, rot: -0.25, spots: [{ x: 9.5, z: -3.5, rot: -0.2 }, { x: 15.0, z: -2.0, rot: -0.5 }, { x: 12.3, z: -0.9, rot: 0.1 }] },
    wreck_beach: { model: 'plot_wreck_beach', x: -8.5, z: -6.0, rot: -0.15, spots: [{ x: -6.0, z: -6.5, rot: 0.2 }, { x: -11.5, z: -5.5, rot: 0.4 }, { x: -8.8, z: -3.6, rot: 0.1 }] },
    tidepool_shelf: { model: 'plot_tidepool_shelf', x: -15.0, z: 0.5, rot: 0.5, spots: [{ x: -14.0, z: -2.5, rot: 0.6 }, { x: -16.5, z: 1.8, rot: 0.9 }] },
    basalt_cliff: { model: 'plot_basalt_cliff', x: 6.0, z: -10.5, rot: 0, spots: [{ x: 3.5, z: -10.5, rot: 0 }, { x: 8.5, z: -10.8, rot: -0.1 }] },
    kelp_shallows: { model: 'plot_kelp_shallows', x: -6.5, z: 10.0, rot: 0.1, spots: [] },
    mooring_deep: { model: 'plot_mooring_deep', x: 12.0, z: 11.0, rot: 0.5, spots: [{ x: 12.0, z: 10.0, rot: -0.4 }] },
    // Outer ring: big plots dressed with props (no plot_* model), lots of build spots each.
    sunset_dunes: { x: 35.6, z: -1.1, rot: 0, spots: [
      { x: 28.2, z: -1.7, rot: -0.3 }, { x: 32.8, z: 3.2, rot: 0.2 }, { x: 38.5, z: 3.4, rot: 0 },
      { x: 43.7, z: 0.6, rot: -0.4 }, { x: 31.6, z: -5.8, rot: 0.1 }, { x: 35.6, z: -1.7, rot: 0 },
    ] },
    gull_headland: { x: -40.2, z: 5.8, rot: 0, spots: [
      { x: -33.9, z: 3.4, rot: 0.3 }, { x: -36.8, z: 8.6, rot: 0.1 }, { x: -42.0, z: 10.9, rot: -0.2 },
      { x: -47.1, z: 7.5, rot: 0.6 }, { x: -39.7, z: 5.2, rot: 0 },
    ] },
    driftwood_flats: { x: 1.0, z: -10.0, rot: 0, spots: [{ x: 4.6, z: -4.9, rot: -0.2 }, { x: 10.3, z: -9.3, rot: -0.3 }, { x: 6.7, z: -14.4, rot: 0.2 }, { x: -2.6, z: -15.1, rot: -0.4 }, { x: -8.3, z: -10.7, rot: 0.0 }, { x: -4.7, z: -5.6, rot: -0.1 }] },
    east_strand: { x: 22.5, z: -8.0, rot: 0, spots: [{ x: 25.3, z: -2.9, rot: -0.4 }, { x: 29.6, z: -8.5, rot: 0.0 }, { x: 24.1, z: -13.4, rot: -0.5 }, { x: 16.4, z: -10.8, rot: -0.1 }, { x: 17.1, z: -4.4, rot: -0.4 }] },
    west_strand: { x: -24.0, z: -8.5, rot: 0, spots: [{ x: -21.0, z: -3.1, rot: -0.4 }, { x: -16.4, z: -9.0, rot: -0.1 }, { x: -22.2, z: -14.1, rot: 0.3 }, { x: -30.6, z: -11.5, rot: -0.4 }, { x: -29.8, z: -4.8, rot: -0.3 }] },
    high_meadow: { x: 0.0, z: -24.5, rot: 0, spots: [{ x: 6.4, z: -18.9, rot: 0.1 }, { x: 15.3, z: -22.2, rot: 0.4 }, { x: 15.1, z: -26.8, rot: 0.1 }, { x: 6.1, z: -30.1, rot: -0.1 }, { x: -6.4, z: -30.1, rot: 0.5 }, { x: -15.3, z: -26.8, rot: -0.5 }, { x: -15.1, z: -22.2, rot: 0.4 }, { x: -6.3, z: -18.9, rot: -0.2 }] },
    east_meadow: { x: 30.0, z: -20.5, rot: 0, spots: [{ x: 33.2, z: -15.9, rot: -0.4 }, { x: 38.2, z: -19.9, rot: -0.4 }, { x: 34.9, z: -24.5, rot: -0.2 }, { x: 26.8, z: -25.1, rot: 0.3 }, { x: 21.8, z: -21.1, rot: -0.3 }, { x: 25.1, z: -16.5, rot: 0.1 }] },
    west_meadow: { x: -26.5, z: -22.5, rot: 0, spots: [{ x: -23.4, z: -17.4, rot: 0.1 }, { x: -18.6, z: -21.8, rot: -0.1 }, { x: -21.7, z: -26.9, rot: 0.0 }, { x: -29.6, z: -27.6, rot: -0.4 }, { x: -34.4, z: -23.2, rot: -0.4 }, { x: -31.3, z: -18.1, rot: -0.3 }] },
    kings_shelf: { x: -16.0, z: -37.0, rot: 0, spots: [{ x: -11.8, z: -33.2, rot: 0.2 }, { x: -5.1, z: -36.5, rot: -0.1 }, { x: -9.4, z: -40.3, rot: -0.2 }, { x: -20.2, z: -40.8, rot: 0.1 }, { x: -26.9, z: -37.5, rot: -0.0 }, { x: -22.6, z: -33.7, rot: -0.2 }] },
    lantern_atoll: { x: 31.0, z: 25.3, rot: 0, spots: [
      { x: 25.9, z: 23.0, rot: 0.4 }, { x: 31.0, z: 21.3, rot: 0 }, { x: 36.2, z: 25.9, rot: -0.3 },
      { x: 31.6, z: 29.3, rot: 3.1 }, { x: 26.4, z: 28.2, rot: 2.6 },
    ] },
  },

  // Day one: the tarp lean-to and a driftwood fire, always there.
  camp: { model: 'camp_l0', x: -0.4, z: -3.8, rot: 0.25 },

  // A string of sailcloth pennants from the lantern post to the stall (world/life.js).
  pennants: { from: [-0.35, 2.75, -1.95], to: [2.75, 3.0, -3.0] },

  // Default places for buildings that B completes without placement (no build:placing ack).
  defaultBuildingSpots: {
    shop: { x: 4.1, z: -3.6, rot: -0.35 },
    cooler: { x: -1.2, z: 0.2, rot: 0.3 },
    workers_hut: { x: -6.0, z: -6.5, rot: 0.2 },
    smokehouse: { x: 9.5, z: -3.5, rot: -0.2 },
    aquarium: { x: 3.5, z: -10.5, rot: 0 },
    boat_dock: { x: -2.6, z: 3.4, rot: 0.2, water: true },
    reel_mill: { x: 12.3, z: -0.9, rot: 0.1 },
    net_rig: { x: -16.5, z: 1.8, rot: 0.9 },
    cannery: { x: -8.8, z: -3.6, rot: 0.1 },
  },

  // The fisher starts at the water's edge, looking at the sea and at you.
  spawn: { x: 0.9, z: 0.7, facing: 0.35 },
  plotZone: { x: -1.4, z: 1.4 },

  // The pier grows south from the sandbar: a crooked stub on day one, one 3 m module per pier
  // bought (pier_1..pier_6). D's modules: deck top 0.75 m, origin at water level.
  pierLine: {
    from: [3.3, 0.6], dir: [0.12, 1], width: 2.0,
    stub: 'pier_patched',
    modules: ['pier_straight', 'pier_straight_b', 'pier_patched', 'pier_straight', 'pier_straight_b', 'pier_straight'],
    end: 'pier_end',
  },
  // Boat moored beside the pier stub; worker fishing spots (pier side first, then shores).
  boatSpot: { x: 5.5, z: 3.0, rot: 0.4 },
  workerSpots: [
    { x: -1.6, z: 1.5, face: [-3, 5] },
    { x: 5.8, z: -0.4, face: [9, 5] },
    { pier: 1, side: -1 }, { pier: 2, side: 1 }, { pier: 3, side: -1 }, { pier: 4, side: 1 },
    { x: 13.5, z: 0.4, face: [16, 6], plot: 'palm_spit' },
    { x: -10.5, z: -1.6, face: [-13, 9], plot: 'wreck_beach' },
    { x: 33.3, z: 6.9, face: [33.3, 13.8], plot: 'sunset_dunes' },
    { x: 47.7, z: 3.4, face: [52.9, 6.9], plot: 'sunset_dunes' },
    { x: -39.1, z: 14.4, face: [-39.1, 20.7], plot: 'gull_headland' },
    { x: -50.0, z: 7.5, face: [-56.3, 9.2], plot: 'gull_headland' },
    { x: 39.1, z: 29.3, face: [44.8, 32.2], plot: 'lantern_atoll' },
    { x: 24.8, z: 30.4, face: [19.5, 35.6], plot: 'lantern_atoll' },
  ],

  // Interaction zones that are not buildings (buildings get zones from their placement).
  zones: [],

  // Backdrop props (always there). Plot dressings come from D's plot_* models.
  props: [
    // The start island: palms on a grassy knoll frame the fisher, the camp and the stall; the beach in
    // front stays open. Small things sit in groups along the edge.
    { asset: ['palm_bent'], x: -4.6, z: -3.35, rot: 0.15, scale: 1.0, plot: 'sandbar' },
    { asset: ['palm_twin'], x: 1.29, z: -7.78, rot: 0.5, scale: 1.0, plot: 'sandbar' },
    { asset: ['palm_tall'], x: 7.37, z: -6.43, rot: -0.3, scale: 0.95, plot: 'sandbar' },
    { asset: ['palm_young'], x: -2.51, z: -5.89, rot: 0.6, scale: 1.0, plot: 'sandbar' },
    { asset: ['bush_seagrape'], x: 2.9, z: -6.9, rot: 0.7, scale: 1.1, plot: 'sandbar' },
    { asset: ['bush_seagrape_s'], x: -0.4, z: -7.2, rot: 2.0, scale: 1.2, plot: 'sandbar' },
    { asset: ['bush_seagrape_s'], x: -3.1, z: -3.6, rot: 0.4, scale: 1.1, plot: 'sandbar' },
    { asset: ['bush_spiky'], x: 4.8, z: -6.6, rot: 1.2, scale: 0.9, plot: 'sandbar' },
    { asset: ['bush_seagrape_s'], x: 6.1, z: -1.6, rot: 1.1, scale: 0.9, plot: 'sandbar' },
    { asset: ['beach_grass_a'], x: -2.0, z: -1.9, rot: 0.3, scale: 1.0, plot: 'sandbar' },
    { asset: ['beach_grass_a'], x: -3.2, z: -1.6, rot: 1.4, scale: 0.9, plot: 'sandbar' },
    { asset: ['beach_grass_a'], x: -2.4, z: -4.9, rot: 2.2, scale: 1.1, plot: 'sandbar' },
    { asset: ['beach_grass_a'], x: 0.4, z: -6.2, rot: 0.8, scale: 1.1, plot: 'sandbar' },
    { asset: ['beach_grass_b'], x: 2.3, z: -6.0, rot: 2.9, scale: 1.0, plot: 'sandbar' },
    { asset: ['beach_grass_b'], x: 5.3, z: -5.4, rot: 1.1, scale: 1.1, plot: 'sandbar' },
    { asset: ['beach_grass_a'], x: 6.2, z: -3.4, rot: 4.0, scale: 1.0, plot: 'sandbar' },
    { asset: ['beach_grass_a'], x: 3.4, z: -7.9, rot: 2.0, scale: 1.2, plot: 'sandbar' },
    { asset: ['beach_grass_a'], x: -1.2, z: -6.3, rot: 3.6, scale: 1.1, plot: 'sandbar' },
    { asset: ['rock_shore'], x: -2.5, z: 1.5, rot: 2.6, plot: 'sandbar' },
    { asset: ['rock_m'], x: -3.5, z: -0.6, rot: 0.8, scale: 0.9, plot: 'sandbar' },
    { asset: ['rock_s'], x: -2.9, z: 0.2, rot: 1.2, scale: 1.1, plot: 'sandbar' },
    { asset: ['rock_shore'], x: 6.6, z: -2.6, rot: 0.9, scale: 0.9, plot: 'sandbar' },
    { asset: ['rock_s'], x: 1.9, z: 2.0, rot: 0.5, scale: 0.8, plot: 'sandbar' },
    { asset: ['fish_crate'], x: 2.35, z: -0.75, rot: 0.5, plot: 'sandbar' },
    { asset: ['barrel_net'], x: 2.3, z: -1.7, rot: 0.4, plot: 'sandbar' },
    { asset: ['net_rack'], x: -1.9, z: -0.7, rot: 0.95, scale: 0.8, plot: 'sandbar' },
    { asset: ['rope_coil'], x: 2.2, z: 0.15, rot: 0.2, plot: 'sandbar' },
    { asset: ['crab_pot'], x: 5.4, z: -1.2, rot: -0.7, scale: 0.9, plot: 'sandbar' },
    { asset: ['lantern_post'], x: -0.5, z: -1.9, rot: 0.4, scale: 0.85, plot: 'sandbar' },
    { asset: ['starfish_a'], x: 0.0, z: 1.75, rot: 2.6, scale: 1.3, plot: 'sandbar' },
    { asset: ['shells_a'], x: -1.1, z: 1.55, rot: 0.6, scale: 1.1, plot: 'sandbar' },
    { asset: ['driftwood_log'], x: -1.6, z: 1.0, rot: 0.35, scale: 0.7, plot: 'sandbar' },
    { asset: ['coconut_pile'], x: -2.0, z: -3.1, rot: 0.4, scale: 1.2, plot: 'sandbar' },
    { asset: ['rock_l'], x: -9.6, z: 12.4, rot: 1.9, scale: 1.25 },
    { asset: ['rock_m'], x: 8.5, z: 3.5, rot: 2.2 },
    { asset: ['rock_m'], x: -5.9, z: -1.6, rot: 1.2 },
    // Fishing grounds' landmarks (Blender builds; skipped until their models exist).
    { asset: ['coral_bed_a'], x: 9, z: 35, rot: 0.4 }, { asset: ['coral_bed_b'], x: 15, z: 39, rot: 2.1 },
    { asset: ['coral_bed_a'], x: 14, z: 32, rot: 4.0, scale: 0.8 }, { asset: ['coral_fan_red', 'coral_fan_violet'], x: 6.5, z: 38.5, rot: 1.0 },
    { asset: ['coral_staghorn_pink', 'coral_staghorn_blue'], x: 18, z: 36, rot: 0.2 }, { asset: ['coral_table_teal', 'coral_table_rose'], x: 11, z: 41, rot: 2.6 },
    { asset: ['coral_brain_gold', 'coral_brain_green'], x: 16.5, z: 34, rot: 0 }, { asset: ['coral_tube_orange', 'coral_tube_purple'], x: 8, z: 33, rot: 1.6 }, { asset: ['coral_seawhip_magenta', 'coral_seawhip_yellow'], x: 12.5, z: 43, rot: 0.8 },
    { asset: ['wreck_brig'], x: -27, z: 30, rot: 0.9 }, { asset: ['coral_bed_b'], x: -22, z: 34, rot: 1.2, scale: 0.7 },
    { asset: ['kelp_cathedral_pillar'], x: -44, z: -11, rot: 0.3, scale: 0.55 }, { asset: ['kelp_cathedral_pillar'], x: -50, z: -12, rot: 1.7, scale: 0.55 },
    { asset: ['kelp_cathedral_pillar'], x: -46, z: -18, rot: 2.9, scale: 0.55 }, { asset: ['kelp_cathedral_pillar'], x: -52, z: -17, rot: 0.9, scale: 0.55 },
    { asset: ['kelp_cathedral_pillar'], x: -42, z: -16, rot: 2.2, scale: 0.55 }, { asset: ['kelp_cathedral_pillar'], x: -48, z: -9, rot: 4.1, scale: 0.55 },
    { asset: ['sea_arch'], x: 4, z: -42, rot: 0.15 },
    { asset: ['wreck_skiff'], x: 52, z: -36, rot: 2.4 }, { asset: ['coral_fan_violet', 'coral_fan_red'], x: 48, z: -41, rot: 0.5, scale: 0.8 },
    { asset: ['marker_buoy'], x: 20, z: 30, rot: 0, float: true }, { asset: ['marker_buoy'], x: -20, z: 26, rot: 0, float: true },
    { asset: ['marker_buoy'], x: -38, z: -10, rot: 0, float: true }, { asset: ['marker_buoy'], x: 10, z: -33, rot: 0, float: true },
    { asset: ['marker_buoy'], x: 43, z: -32, rot: 0, float: true }, { asset: ['marker_buoy'], x: 0, z: 50, rot: 0, float: true },
    // Sunset Dunes: palms on the crest, grass in the hollows, driftwood washed up on the waterline.
    // The build land's greenery (kept to the north rims so the middle stays open to build on).
    { asset: ['beach_grass_a'], x: -11.2, z: -12.0, rot: 0.5, scale: 0.91, plot: 'driftwood_flats' },
    { asset: ['palm_bent'], x: 1.3, z: -16.8, rot: 1.8, scale: 1.14, plot: 'driftwood_flats' },
    { asset: ['bush_seagrape_s'], x: 8.9, z: -15.2, rot: 0.9, scale: 0.97, plot: 'driftwood_flats' },
    { asset: ['bush_seagrape_s'], x: 4.1, z: -17.2, rot: 2.1, scale: 0.92, plot: 'driftwood_flats' },
    { asset: ['palm_young'], x: 1.2, z: -17.6, rot: 5.2, scale: 1.13, plot: 'driftwood_flats' },
    { asset: ['palm_young'], x: 3.0, z: -17.3, rot: 4.5, scale: 0.91, plot: 'driftwood_flats' },
    { asset: ['palm_bent'], x: -4.9, z: -16.6, rot: 1.8, scale: 0.94, plot: 'driftwood_flats' },
    { asset: ['palm_bent'], x: -8.3, z: -13.1, rot: 2.2, scale: 1.01, plot: 'driftwood_flats' },
    { asset: ['bush_seagrape_s'], x: 1.5, z: -16.6, rot: 0.8, scale: 0.89, plot: 'driftwood_flats' },
    { asset: ['palm_young'], x: 9.4, z: -16.0, rot: 1.0, scale: 0.94, plot: 'driftwood_flats' },
    { asset: ['bush_seagrape'], x: 30.8, z: -9.2, rot: 5.4, scale: 0.90, plot: 'east_strand' },
    { asset: ['bush_seagrape'], x: 27.0, z: -13.9, rot: 5.9, scale: 0.85, plot: 'east_strand' },
    { asset: ['palm_twin'], x: 30.2, z: -10.9, rot: 0.1, scale: 1.09, plot: 'east_strand' },
    { asset: ['palm_twin'], x: 30.4, z: -10.8, rot: 2.6, scale: 0.93, plot: 'east_strand' },
    { asset: ['palm_tall'], x: 18.3, z: -15.3, rot: 2.8, scale: 1.10, plot: 'east_strand' },
    { asset: ['bush_seagrape'], x: 19.7, z: -15.1, rot: 2.5, scale: 0.94, plot: 'east_strand' },
    { asset: ['palm_twin'], x: 23.5, z: -14.8, rot: 0.4, scale: 0.87, plot: 'east_strand' },
    { asset: ['palm_bent'], x: -15.8, z: -12.2, rot: 0.6, scale: 1.00, plot: 'west_strand' },
    { asset: ['palm_bent'], x: -26.6, z: -16.6, rot: 0.4, scale: 0.87, plot: 'west_strand' },
    { asset: ['bush_seagrape_s'], x: -16.8, z: -14.0, rot: 3.7, scale: 0.97, plot: 'west_strand' },
    { asset: ['palm_young'], x: -17.4, z: -14.1, rot: 3.0, scale: 0.91, plot: 'west_strand' },
    { asset: ['bush_seagrape_s'], x: -15.7, z: -13.4, rot: 3.0, scale: 1.04, plot: 'west_strand' },
    { asset: ['bush_seagrape_s'], x: -24.9, z: -15.4, rot: 0.9, scale: 0.99, plot: 'west_strand' },
    { asset: ['palm_bent'], x: -22.3, z: -15.9, rot: 4.3, scale: 0.89, plot: 'west_strand' },
    { asset: ['beach_grass_a'], x: 14.5, z: -29.3, rot: 3.3, scale: 1.07, plot: 'high_meadow' },
    { asset: ['beach_grass_a'], x: 17.3, z: -28.0, rot: 5.0, scale: 1.09, plot: 'high_meadow' },
    { asset: ['palm_tall'], x: -19.8, z: -25.0, rot: 3.1, scale: 1.06, plot: 'high_meadow' },
    { asset: ['bush_seagrape_s'], x: -1.5, z: -32.9, rot: 1.6, scale: 1.04, plot: 'high_meadow' },
    { asset: ['palm_twin'], x: -5.7, z: -31.9, rot: 5.9, scale: 0.93, plot: 'high_meadow' },
    { asset: ['beach_grass_a'], x: 19.5, z: -25.8, rot: 2.1, scale: 0.97, plot: 'high_meadow' },
    { asset: ['bush_seagrape'], x: -2.0, z: -32.5, rot: 3.0, scale: 1.03, plot: 'high_meadow' },
    { asset: ['bush_seagrape'], x: -18.1, z: -26.7, rot: 5.6, scale: 1.07, plot: 'high_meadow' },
    { asset: ['beach_grass_a'], x: -21.1, z: -24.5, rot: 2.7, scale: 1.02, plot: 'high_meadow' },
    { asset: ['bush_seagrape_s'], x: 12.3, z: -31.9, rot: 2.9, scale: 1.06, plot: 'high_meadow' },
    { asset: ['palm_tall'], x: 34.9, z: -25.5, rot: 0.2, scale: 1.01, plot: 'east_meadow' },
    { asset: ['beach_grass_a'], x: 32.4, z: -27.0, rot: 5.1, scale: 1.14, plot: 'east_meadow' },
    { asset: ['beach_grass_a'], x: 21.5, z: -23.9, rot: 3.4, scale: 0.81, plot: 'east_meadow' },
    { asset: ['palm_tall'], x: 19.3, z: -22.5, rot: 3.3, scale: 1.13, plot: 'east_meadow' },
    { asset: ['palm_tall'], x: 34.7, z: -26.9, rot: 0.2, scale: 0.87, plot: 'east_meadow' },
    { asset: ['bush_seagrape'], x: 29.9, z: -27.3, rot: 1.6, scale: 0.95, plot: 'east_meadow' },
    { asset: ['bush_seagrape'], x: 38.6, z: -25.3, rot: 5.6, scale: 1.03, plot: 'east_meadow' },
    { asset: ['bush_seagrape'], x: -36.0, z: -25.3, rot: 3.3, scale: 0.98, plot: 'west_meadow' },
    { asset: ['bush_seagrape'], x: -25.4, z: -29.4, rot: 3.8, scale: 1.07, plot: 'west_meadow' },
    { asset: ['palm_twin'], x: -18.9, z: -26.3, rot: 3.5, scale: 0.91, plot: 'west_meadow' },
    { asset: ['palm_twin'], x: -27.7, z: -29.7, rot: 5.5, scale: 0.82, plot: 'west_meadow' },
    { asset: ['palm_twin'], x: -18.0, z: -24.7, rot: 3.1, scale: 1.00, plot: 'west_meadow' },
    { asset: ['palm_bent'], x: -37.9, z: -23.0, rot: 2.0, scale: 1.14, plot: 'west_meadow' },
    { asset: ['beach_grass_a'], x: -32.4, z: -27.7, rot: 2.8, scale: 0.99, plot: 'west_meadow' },
    { asset: ['beach_grass_a'], x: -24.9, z: -30.3, rot: 5.7, scale: 1.11, plot: 'west_meadow' },
    { asset: ['palm_bent'], x: -16.8, z: -24.5, rot: 0.8, scale: 0.95, plot: 'west_meadow' },
    { asset: ['palm_twin'], x: -22.3, z: -28.5, rot: 1.3, scale: 0.91, plot: 'west_meadow' },
    { asset: ['beach_grass_a'], x: -5.4, z: -41.2, rot: 0.9, scale: 1.11, plot: 'kings_shelf' },
    { asset: ['palm_tall'], x: -18.7, z: -41.8, rot: 2.5, scale: 0.97, plot: 'kings_shelf' },
    { asset: ['bush_seagrape'], x: -16.9, z: -42.8, rot: 4.4, scale: 1.15, plot: 'kings_shelf' },
    { asset: ['beach_grass_a'], x: -8.1, z: -41.3, rot: 2.0, scale: 1.05, plot: 'kings_shelf' },
    { asset: ['palm_twin'], x: -14.2, z: -42.3, rot: 4.4, scale: 0.93, plot: 'kings_shelf' },
    { asset: ['palm_tall'], x: -17.4, z: -42.0, rot: 0.7, scale: 1.12, plot: 'kings_shelf' },
    { asset: ['palm_tall'], x: -0.6, z: -37.8, rot: 1.6, scale: 0.81, plot: 'kings_shelf' },
    { asset: ['bush_seagrape'], x: -29.2, z: -37.9, rot: 5.1, scale: 1.10, plot: 'kings_shelf' },
    { asset: ['palm_twin'], x: -30.1, z: -39.7, rot: 0.9, scale: 1.12, plot: 'kings_shelf' },
    { asset: ['palm_tall'], x: -22.4, z: -42.1, rot: 1.7, scale: 1.08, plot: 'kings_shelf' },
    { asset: ['palm_twin'], x: 40.8, z: -6.9, rot: 0.4, plot: 'sunset_dunes' },
    { asset: ['palm_tall'], x: 37.9, z: -8.6, rot: 2.1, scale: 0.9, plot: 'sunset_dunes' },
    { asset: ['palm_bent'], x: 47.1, z: -4.0, rot: -0.9, plot: 'sunset_dunes' },
    { asset: ['palm_young'], x: 25.9, z: 2.9, rot: 1.3, plot: 'sunset_dunes' },
    { asset: ['palm_bent'], x: 41.4, z: 6.3, rot: 2.8, scale: 0.85, plot: 'sunset_dunes' },
    { asset: ['bush_seagrape'], x: 44.3, z: -7.5, rot: 0.7, plot: 'sunset_dunes' },
    { asset: ['bush_seagrape_s'], x: 34.5, z: -7.8, rot: 2.2, plot: 'sunset_dunes' },
    { asset: ['beach_grass_a'], x: 29.9, z: -7.5, rot: 0.3, plot: 'sunset_dunes' },
    { asset: ['beach_grass_b'], x: 36.2, z: -9.2, rot: 1.7, plot: 'sunset_dunes' },
    { asset: ['beach_grass_a'], x: 46.0, z: -6.3, rot: 2.5, plot: 'sunset_dunes' },
    { asset: ['beach_grass_b'], x: 27.6, z: 4.6, rot: 0.9, plot: 'sunset_dunes' },
    { asset: ['beach_grass_a'], x: 45.4, z: 4.0, rot: 1.1, plot: 'sunset_dunes' },
    { asset: ['driftwood_log'], x: 35.6, z: 6.9, rot: 0.2, plot: 'sunset_dunes' },
    { asset: ['driftwood_branch'], x: 29.3, z: 6.0, rot: 2.4, plot: 'sunset_dunes' },
    { asset: ['shells_a'], x: 38.5, z: 7.1, rot: 0.5, plot: 'sunset_dunes' },
    { asset: ['coconut_pile'], x: 39.7, z: -4.6, rot: 0, plot: 'sunset_dunes' },
    { asset: ['rock_cluster'], x: 48.9, z: 0.0, rot: 1.4, plot: 'sunset_dunes' },
    { asset: ['signpost'], x: 26.2, z: -4.4, rot: -0.6, plot: 'sunset_dunes' },
    { asset: ['lantern_post'], x: 30.5, z: 0.9, rot: 0, plot: 'sunset_dunes' },
    // Gull Headland: wind-bent scrub on grey rock, a cairn path up the knoll, nets drying.
    { asset: ['rock_l'], x: -46.6, z: -1.1, rot: 0.6, plot: 'gull_headland' },
    { asset: ['rock_cluster'], x: -49.4, z: 2.9, rot: 2.2, plot: 'gull_headland' },
    { asset: ['columns_steps'], x: -42.5, z: 2.3, rot: -0.4, plot: 'gull_headland' },
    { asset: ['cairn_lantern'], x: -44.3, z: -0.6, rot: 0, plot: 'gull_headland' },
    { asset: ['cairn_lantern'], x: -37.9, z: 1.1, rot: 0, plot: 'gull_headland' },
    { asset: ['cairn_lantern'], x: -32.8, z: 7.5, rot: 0, plot: 'gull_headland' },
    { asset: ['bush_spiky'], x: -48.3, z: -2.3, rot: 1.0, plot: 'gull_headland' },
    { asset: ['bush_spiky'], x: -34.5, z: -0.6, rot: 2.6, plot: 'gull_headland' },
    { asset: ['bush_seagrape'], x: -43.7, z: 13.2, rot: 0.4, plot: 'gull_headland' },
    { asset: ['bush_seagrape_s'], x: -31.6, z: 10.9, rot: 1.9, plot: 'gull_headland' },
    { asset: ['palm_young'], x: -46.0, z: 12.1, rot: 2.9, plot: 'gull_headland' },
    { asset: ['net_rack'], x: -37.4, z: 13.8, rot: 0.1, plot: 'gull_headland' },
    { asset: ['rock_shore'], x: -50.6, z: 10.9, rot: 0.8, plot: 'gull_headland' },
    // Lantern Atoll: a ring of palms and lanterns around a sandy middle, a mooring post offshore.
    { asset: ['palm_tall'], x: 23.6, z: 25.9, rot: 0.5, plot: 'lantern_atoll' },
    { asset: ['palm_bent'], x: 38.5, z: 21.8, rot: -1.2, plot: 'lantern_atoll' },
    { asset: ['palm_twin'], x: 28.7, z: 18.2, rot: 1.6, scale: 0.85, plot: 'lantern_atoll' },
    { asset: ['palm_young'], x: 36.2, z: 30.5, rot: 2.4, plot: 'lantern_atoll' },
    { asset: ['lantern_post'], x: 28.2, z: 20.7, rot: 0, plot: 'lantern_atoll' },
    { asset: ['lantern_post'], x: 34.5, z: 22.4, rot: 0, plot: 'lantern_atoll' },
    { asset: ['lantern_post'], x: 33.9, z: 28.7, rot: 0, plot: 'lantern_atoll' },
    { asset: ['lantern_post'], x: 28.2, z: 30.5, rot: 0, plot: 'lantern_atoll' },
    { asset: ['tide_pool_a'], x: 31.0, z: 25.3, rot: 0.3, plot: 'lantern_atoll' },
    { asset: ['anchor'], x: 38.5, z: 27.0, rot: 1.1, plot: 'lantern_atoll' },
    { asset: ['rope_coil'], x: 24.7, z: 29.3, rot: 0.4, plot: 'lantern_atoll' },
    { asset: ['beach_grass_b'], x: 25.3, z: 20.7, rot: 2.0, plot: 'lantern_atoll' },
    { asset: ['shells_a'], x: 32.8, z: 31.6, rot: 0.2, plot: 'lantern_atoll' },
    { asset: ['mooring_dolphin'], x: 42.0, z: 24.1, rot: 0.3, plot: 'lantern_atoll' },
    { asset: ['starfish_a'], x: 35.1, z: 31.0, rot: 1.2, plot: 'lantern_atoll' },
    { asset: ['starfish_a'], x: 24.1, z: 22.4, rot: 0.4, plot: 'lantern_atoll' },
    { asset: ['seaweed_pile_a'], x: 39.1, z: 24.1, rot: 2.0, plot: 'lantern_atoll' },
    { asset: ['coconut_pile'], x: 25.3, z: 27.0, rot: 0.6, plot: 'lantern_atoll' },
    { asset: ['seaweed_pile_a'], x: 32.2, z: 7.5, rot: 0.9, plot: 'sunset_dunes' },
    { asset: ['starfish_a'], x: 40.2, z: 7.8, rot: 2.2, plot: 'sunset_dunes' },
    { asset: ['shells_a'], x: 27.0, z: 3.4, rot: 1.4, plot: 'sunset_dunes' },
    { asset: ['rock_m'], x: -51.2, z: 4.6, rot: 1.0, plot: 'gull_headland' },
    { asset: ['rock_s'], x: -33.3, z: 12.6, rot: 0.5, plot: 'gull_headland' },
    { asset: ['shells_a'], x: -35.6, z: 14.4, rot: 2.5, plot: 'gull_headland' },
  ],

  // Scattered beds (seeded so the cove looks the same every time).
  scatter: [
    { asset: ['kelp_a'], x: -6, z: 15, r: 4.2, count: 11, scale: [1.2, 1.9], seed: 3, minDepth: 1.8 },
    { asset: ['kelp_a'], x: 13, z: 14.5, r: 2.8, count: 6, scale: [1.1, 1.7], seed: 8, minDepth: 1.8 },
    { asset: ['kelp_a'], x: -13, z: 9, r: 2.2, count: 4, scale: [0.9, 1.3], seed: 5, minDepth: 1.2 },
    // Kelp forests off the outer ring, so the new water has life in it.
    { asset: ['kelp_a'], x: 30, z: 12, r: 5, count: 14, scale: [1.2, 2.0], seed: 11, minDepth: 1.6 },
    { asset: ['kelp_a'], x: -36, z: 16, r: 5, count: 14, scale: [1.1, 1.9], seed: 12, minDepth: 1.6 },
    { asset: ['kelp_a'], x: 37, z: 23, r: 4, count: 10, scale: [1.0, 1.8], seed: 13, minDepth: 1.6 },
    { asset: ['kelp_a'], x: 18, z: 28, r: 4, count: 9, scale: [1.0, 1.7], seed: 14, minDepth: 1.6 },
  ],

  // Where each fish habitat lives (fish-behaviour.json `habitat`). Areas are circles.
  habitats: {
    surface: { minDepth: 1.2, areas: [{ x: 4, z: 18, r: 12 }, { x: -4, z: 10, r: 7 }, { x: 31, z: 11, r: 6 }, { x: 38, z: 22, r: 5 }, ...ring(27, 12, 7, 0.2)] },
    driftwood: { minDepth: 0.8, areas: [{ x: -5, z: 4.5, r: 4 }, { x: 10, z: 4, r: 4 }] },
    bottom: { minDepth: 1.5, areas: [{ x: 0, z: 7, r: 7 }, { x: 11, z: 9, r: 5 }, ...ring(25, 10, 6, 0.5)] },
    rocks: { minDepth: 0.9, areas: [{ x: -12, z: 6, r: 4.5 }, { x: -9.5, z: 12.5, r: 3.5 }, { x: -36, z: 15, r: 5 }, { x: 45, z: -4, r: 4 }] },
    kelp: { minDepth: 2.0, areas: [{ x: -6, z: 15, r: 5 }, { x: 30, z: 12, r: 5 }, { x: -36, z: 16, r: 5 }, { x: 37, z: 23, r: 4 }] },
    mid: { minDepth: 3.0, areas: [{ x: 6, z: 17, r: 8 }, { x: -2, z: 20, r: 8 }, ...ring(33, 12, 8, 0.1)] },
    deep: { minDepth: 6.0, areas: [{ x: 6, z: 26, r: 8 }, { x: 30, z: 34, r: 8 }, ...ring(44, 14, 9, 0.3)] },
    // The open sea: roaming schools and hunters well off the island, all the way round.
    open: { minDepth: 5.0, areas: ring(38, 16, 10, 0) },
    // Far out, the deepest water: the big and rare ones (and most of the elemental fish).
    abyss: { minDepth: 9.0, areas: ring(60, 18, 12, 0.15) },
  },


  // Fishing grounds (Casper 9 Nov: "special locations for certain fishes that change with time",
  // "different places with different colours, sunken ships, colourful coral"): named places round
  // the island, each with its own water colour, landmark models and residents by time of day
  // (src/fishing/grounds.js). Props are placed when their models exist (Blender builds).
  grounds: [
    { id: 'coral_garden', name: 'The Coral Garden', x: 12, z: 37, r: 10, tint: '#36d6c0', strength: 0.55,
      residents: { day: ['reefbeak_parrotfish', 'barnacle_rockling', 'chartline_mackerel'], dusk: ['lampfin_gurnard', 'reefbeak_parrotfish'], night: ['glassfloat_jelly', 'moonwake_ribbonfish'] } },
    { id: 'sunken_brig', name: 'The Sunken Brig', x: -27, z: 30, r: 9, tint: '#1f7a62', strength: 0.5,
      residents: { day: ['bellows_grouper', 'inkwell_cuttlefin', 'oyster_hoarder'], dusk: ['inkwell_cuttlefin', 'rigging_shark'], night: ['rigging_shark', 'golden_eel'] } },
    { id: 'kelp_cathedral', name: 'The Kelp Cathedral', x: -47, z: -14, r: 11, tint: '#5c7a2c', strength: 0.5,
      residents: { day: ['kelp_wraith', 'knotted_needlefish'], dusk: ['tallow_candlefish', 'kelp_wraith', 'lampfin_gurnard'], night: ['golden_eel', 'kelp_wraith'] } },
    { id: 'stone_arch', name: 'The Stone Arch', x: 4, z: -42, r: 10, tint: '#2c5d8f', strength: 0.45,
      residents: { day: ['weathervane_gar', 'spindrift_flyingfish', 'signalflag_tuna'], dusk: ['signalflag_tuna', 'mossneck'], night: ['mossneck', 'moonwake_ribbonfish'] } },
    { id: 'golden_shallows', name: 'The Golden Shallows', x: 51, z: -38, r: 10, tint: '#c8b468', strength: 0.5,
      residents: { day: ['shingle_skipper', 'saltcrust_sole', 'keelback_sawfish'], dusk: ['keelback_sawfish', 'sailcloth_ray'], night: ['glassfloat_jelly', 'saltcrust_sole'] } },
    { id: 'the_deep', name: 'The Deep', x: 0, z: 63, r: 14, tint: '#1b2c74', strength: 0.55,
      residents: { day: ['diamond_coelacanth', 'golden_eel', 'hullback_sunfish'], dusk: ['anchorjaw_leviathan', 'diamond_coelacanth'], night: ['drowned_lighthouse', 'anchorjaw_leviathan', 'golden_eel'] } },
  ],

  // Kelp drawn as swaying silhouettes only when the kelp model is missing.
  kelpBeds: [{ x: -6, z: 15, r: 4.5, count: 14 }, { x: 13, z: 15, r: 3, count: 7 }],

  // Lighting matched to art/concepts/world/driftwood_cove_key.webp
  palette: {
    sun: '#ffcf8a',
    sunIntensity: 3.0,
    sky: '#9fd2d6',
    ground: '#5a3d22',
    hemiIntensity: 1.85,
    fog: '#1c5a52',
    fogDensity: 0.0068,
    background: '#0f3a35',
    water: {
      shallow: '#3fe6ca',
      mid: '#0fa693',
      deep: '#07606e',
      abyss: '#063c58',
      foam: '#fff4dc',
      skyHorizon: '#f7d79a',
      skyZenith: '#7cc3c8',
    },
    sand: { dry: '#f8d38a', wet: '#cf9f5c', under: '#dcc88e' },
    grass: { base: '#93b03a', tip: '#dcd65c', dark: '#567f2c' },
    rock: { base: '#6b6257', light: '#a89a84', moss: '#9fb040' },
  },
};
