export type GamePhase = 'title' | 'playing' | 'paused' | 'busted';

export type TimeOfDay = 'sunset' | 'midnight' | 'daylight';

export type CameraMode = 'chase' | 'low' | 'hood' | 'orbit';

export type VehicleKind = 'supercar' | 'muscle' | 'police' | 'coupe' | 'suv';

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  name?: string;
}

export interface RampCollider {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  heading: number; // direction the ramp launches toward (radians, 0 = -Z, +PI/2 = -X, etc. matching sin/cos)
  label: string;
}

export interface RadarBlip {
  x: number;
  z: number;
  type: 'police' | 'checkpoint' | 'cash' | 'supercar' | 'parked';
  heading?: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: 'driving' | 'onfoot';
  speedMph: number;
  gear: number;
  rpmRatio: number;
  nitro: number; // 0..100
  health: number; // 0..100
  cash: number;
  wantedStars: number; // 0..5
  wantedProgress: number; // 0..1 (flashing/cooldown indicator)
  policeAlert: boolean;
  district: string;
  vehicleName: string;
  vehicleKind: VehicleKind | null;
  nearVehiclePrompt: string | null;
  driftPoints: number;
  driftMultiplier: number;
  airTime: number;
  stuntBanner: string | null;
  raceActive: boolean;
  raceCheckpoint: number;
  raceTotalCheckpoints: number;
  raceTimer: number;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  blips: RadarBlip[];
  bestCash: number;
  bestDrift: number;
  bestRaceTime: number | null;
}

export interface GameSettings {
  paintColor: string;
  muted: boolean;
  timeOfDay: TimeOfDay;
}
