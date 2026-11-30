// Fixed catalogue: the 38 categories (user's list, 2026-11-28), grouped,
// plus the engine list from the MRS Website used as starter items.

export const GROUPS = [
  { id: 'engine', name: 'Engine', icon: 'engine' },
  { id: 'drive', name: 'Gearbox & Drive', icon: 'gear' },
  { id: 'axle', name: 'Axle & Suspension', icon: 'axle' },
  { id: 'steer', name: 'Steering & Pumps', icon: 'wheel' },
  { id: 'body', name: 'Cabin & Body', icon: 'truck' },
  { id: 'wheel', name: 'Wheels & Others', icon: 'tyre' },
];

// id, name, group, short description, aka = other words people use (for search)
export const CATEGORIES = [
  ['cabin', 'Cabin', 'body', 'Complete & half-cut cabins', 'kabin halfcut half cut'],
  ['engine', 'Engine', 'engine', 'Complete engines by code', 'enjin motor'],
  ['tyre', 'Tyre', 'wheel', 'Heavy commercial tyres', 'tayar tire'],
  ['rim', 'Rim', 'wheel', 'Steel & alloy rims', 'wheel sport rim'],
  ['frontaxle', 'Front Axle', 'axle', 'Steer axle assemblies', 'depan axle front'],
  ['rearaxle', 'Rear Axle', 'axle', 'Drive axle housings', 'belakang axle housing'],
  ['bogie', 'Bogie Set', 'axle', 'Twin-axle bogies', 'tandem boogie'],
  ['spring', 'Spring', 'axle', 'Leaf spring sets', 'leaf spring per'],
  ['longshaft', 'Long Shaft', 'drive', 'Propeller shafts', 'propeller prop shaft drive shaft'],
  ['diffgear', 'Diff Gear', 'drive', 'Differentials & ratios', 'differential crown pinion'],
  ['steeringbox', 'Steering Box', 'steer', 'Power steering gearbox', 'steering gear box power steering'],
  ['masterpump', 'Master Pump', 'steer', 'Brake & clutch master', 'master cylinder brake pump clutch pump'],
  ['radiator', 'Radiator', 'engine', 'Cooling assemblies', 'radiator cooling'],
  ['dieseltank', 'Diesel Tank', 'wheel', 'Aluminium & steel tanks', 'fuel tank tangki minyak'],
  ['speedgear', 'Speed Gear', 'drive', 'Gearboxes, 5 to 12 speed', 'gearbox transmission gear box'],
  ['light', 'Light', 'body', 'Headlights, left & right', 'headlight head lamp lampu'],
  ['bumper', 'Bumper', 'body', 'Steel & FRP bumpers', 'front bumper'],
  ['signallight', 'Signal Light', 'body', 'Signal & side lamps', 'signal lamp indicator corner lamp lampu signal'],
  ['laibar', 'Laibar', 'axle', 'Torque rods with bushings', 'torque rod lai bar v rod'],
  ['vbar', 'V Bar', 'axle', 'Radius rods for rear axle', 'radius rod vbar'],
  ['trunion', 'Trunion Shaft', 'axle', 'Dumper suspension shafts', 'trunnion'],
  ['door', 'Door', 'body', 'Cabin door assemblies', 'pintu cabin door'],
  ['mirror', 'Mirror', 'body', 'Wing & door mirrors', 'cermin side mirror'],
  ['drum', 'Drum', 'axle', 'Brake drums', 'brake drum'],
  ['brakeshoe', 'Brake Shoe', 'axle', 'Shoes & linings', 'breakshoe brake lining'],
  ['silencer', 'Silencer', 'wheel', 'Exhaust systems', 'exhaust muffler ekzos'],
  ['mixerpump', 'Mixer Pump', 'steer', 'Concrete mixer hydraulics', 'mixer hydraulic'],
  ['jackpump', 'Jack Pump', 'steer', 'Tipper hoist pumps', 'tipper hoist pto hydraulic'],
  ['camshaft', 'Camshaft', 'engine', 'Camshafts by engine', 'cam shaft'],
  ['piston', 'Piston', 'engine', 'Piston & con-rod sets', 'con rod connecting rod liner'],
  ['valvetappet', 'Valve Tappet Assembly', 'engine', 'Rocker arm & tappet sets', 'rocker arm tappet valve'],
  ['steeringrod', 'Steering Rod', 'steer', 'Tie rods & drag links', 'tie rod drag link'],
  ['crossshaft', 'Cross Shaft', 'drive', 'Cross shafts & U-joints', 'universal joint spider'],
  ['clutch', 'Clutch & Flywheel', 'drive', 'Plates & flywheels', 'clutch plate pressure plate flywheel'],
  ['engineblock', 'Engine Block', 'engine', 'Short & bare blocks', 'block short block'],
  ['turbo', 'Turbocharger', 'engine', 'Turbo units', 'turbo charger'],
  ['shockbar', 'Shock Bar', 'axle', 'Shock absorbers', 'shock absorber damper shockbar'],
  ['steeringcolumn', 'Steering Column', 'steer', 'Columns & control stalks', 'column stalk'],
].map(([id, name, group, desc, aka], i) => ({
  id, name, group, desc, aka, n: String(i + 1).padStart(2, '0'),
  img: id === 'signallight' || id === 'valvetappet' ? null : `img/cat/${id}.jpg`,
}));

export const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

export const BRANDS = ['Nissan / UD', 'Hino', 'Isuzu', 'Fuso', 'Other'];

export const CONDITIONS = ['Good', 'Used', 'Reconditioned', 'Needs repair'];

// Engines from the MRS Website (code, brand, fits, spec, photo)
const E = (code, brand, fits, spec, photo) => ({ code, brand, fits, spec, photo });
export const WEBSITE_ENGINES = [
  E('GE13', 'Nissan / UD', 'UD Quon · CD48 · GK4X', '13.0L Heavy Duty Turbo', 'ge13'),
  E('RH8', 'Nissan / UD', 'UD Big Thumb · CW53 · CWB53', '21.2L V8 Naturally Aspirated', 'rh8'),
  E('FE6', 'Nissan / UD', 'UD Condor · PK Series', '6.9L Medium Duty'),
  E('GH11', 'Nissan / UD', 'UD Quon · UD Quester', '10.8L Heavy Duty Turbo', 'gh11'),
  E('RF8', 'Nissan / UD', 'UD Big Thumb · CW45', '17.0L V8'),
  E('RG8', 'Nissan / UD', 'UD Big Thumb · CW52', '18.0L V8'),
  E('RE8', 'Nissan / UD', 'UD Big Thumb', '16.0L V8'),
  E('RE10', 'Nissan / UD', 'UD Big Thumb', '20.0L V10 Turbo'),
  E('RF10', 'Nissan / UD', 'UD Big Thumb', '21.0L V10 Turbo'),
  E('RH10', 'Nissan / UD', 'UD Big Thumb', '26.0L V10 Turbo'),
  E('GH13', 'Nissan / UD', 'UD Quon · GW13 · GK13', '12.8L Prime Mover', 'gh13'),
  E('PF6', 'Nissan / UD', 'UD Big Thumb · CW530 · CWB530', '12.5L Heavy Duty'),
  E('J08E', 'Hino', 'Hino 500 · Ranger', '7.7L Medium-Heavy Turbo'),
  E('J05D', 'Hino', 'Hino Dutro · Hino 300 Series', '4.7L Turbo I4'),
  E('E13C', 'Hino', 'Hino 700 · Profia', '12.9L Intercooled Turbo', 'e13c'),
  E('J07C / J07E', 'Hino', 'Hino 500 · Ranger', '6.4–6.6L I5'),
  E('K13C', 'Hino', 'Hino Profia · Super Dolphin', '12.9L Heavy Duty', 'k13c'),
  E('F20C / F21C', 'Hino', 'Super Dolphin Profia V8', '20.0–20.9L V8', 'f20c'),
  E('F17D / F17E', 'Hino', 'Super Dolphin F17', '16.7L V8'),
  E('EK100', 'Hino', 'Hino ZM · KB · KF Series', '13.3L Classic'),
  E('P11C', 'Hino', 'Hino 700 · Profia', '10.5L High Torque'),
  E('FC6JEW', 'Hino', 'Hino 500 FC', 'Medium Duty'),
  E('8M20 / 8M21', 'Fuso', 'Super Great FV510 · FV511', '20.1–21.2L V8', '8m20'),
  E('8DC9', 'Fuso', 'The Great / Super Great FV415 · FV515', '16.0L V8'),
  E('6D24', 'Fuso', 'Super Great FU54 · FV54', '12.4L Heavy Duty Turbo'),
  E('8DC11', 'Fuso', 'Super Great FV519', '17.7L V8'),
  E('6M60', 'Fuso', 'Fighter FM · FN · FK', '7.5L Common Rail'),
  E('4HK1', 'Isuzu', 'N-Series / ELF · NQR / NPR', '5.2L Turbo'),
  E('6HK1', 'Isuzu', 'F-Series / Forward · FSR / FVR', '7.8L Turbo'),
  E('6HE1', 'Isuzu', 'Forward · FRR / FSR', '7.1L Direct Injection'),
  E('6HH1', 'Isuzu', 'Forward · FVR / FVM', '8.2L Naturally Aspirated'),
  E('6BD1', 'Isuzu', 'Forward / J-Series · SBR / FCR', '5.8L Naturally Aspirated'),
  E('6WG1', 'Isuzu', 'Giga · CYZ / EXR', '15.7L Heavy Turbo'),
  E('6WF1', 'Isuzu', 'Giga · CXZ / CYZ', '14.2L Turbo'),
  E('10PC1', 'Isuzu', 'C&E Series · CXZ / CVR', '15.0L V10'),
  E('10PD1', 'Isuzu', 'C&E Series · CXZ / CXG', '16.6L V10'),
  E('12PD1', 'Isuzu', 'Heavy C&E Series · EXR / EXD', '20.0L V12'),
  E('8PE1', 'Isuzu', 'C&E Series / Giga · CXZ / CVR', '15.2L V8'),
];

// Extra search words: shop / Malay words -> what they mean
export const SYNONYMS = {
  ud: 'nissan', nissan: 'ud', mitsubishi: 'fuso', fuso: 'mitsubishi',
  enjin: 'engine', kabin: 'cabin', tayar: 'tyre', tire: 'tyre', lampu: 'light',
  cermin: 'mirror', pintu: 'door', tangki: 'tank', ekzos: 'silencer', exhaust: 'silencer',
  gearbox: 'speed gear', transmission: 'speed gear', breakshoe: 'brake shoe', break: 'brake',
  shockbar: 'shock bar', absorber: 'shock bar', 'torque': 'laibar', radius: 'v bar', vbar: 'v bar',
  trunnion: 'trunion', turbocharger: 'turbo', flyweel: 'flywheel', halfcut: 'cabin',
};
