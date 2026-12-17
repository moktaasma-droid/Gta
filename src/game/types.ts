export type GamePhase = 'title' | 'playing' | 'paused' | 'busted' | 'wasted' | 'mission_failed';

export type TimeOfDay = 'sunset' | 'midnight' | 'daylight';
export type WeatherType = 'clear' | 'rain' | 'storm';
export type GraphicsQuality = 'high' | 'mobile';
export type CameraMode = 'chase' | 'low' | 'hood' | 'orbit';

export type CharacterId = 'mateo' | 'victor' | 'dante';

export type WeaponId =
  | 'fists'
  | 'pistol'
  | 'shotgun'
  | 'smg'
  | 'rifle'
  | 'sniper'
  | 'grenade';

export type VehicleKind =
  | 'supercar'
  | 'muscle'
  | 'police'
  | 'coupe'
  | 'suv'
  | 'bike'
  | 'swat'
  | 'boat'
  | 'helicopter';

export type ShopType = 'weapons' | 'garage' | 'clothes' | 'safehouse';

export type RadioStation = 'off' | 'synth' | 'hiphop';

export interface CharacterProfile {
  id: CharacterId;
  name: string;
  role: string;
  bio: string;
  jacketColor: string;
  pantsColor: string;
  accentColor: string;
  skillName: string;
  skillDesc: string;
  startPos: [number, number];
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  damage: number;
  fireRate: number; // shots per second
  range: number;
  spread: number;
  pellets: number;
  magSize: number;
  reloadTime: number;
  price: number;
  ammoPrice: number;
  automatic: boolean;
}

export interface WeaponSlotState {
  id: WeaponId;
  owned: boolean;
  ammoInMag: number;
  reserveAmmo: number;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  duration: number;
}

export interface MissionDef {
  id: string;
  title: string;
  giver: CharacterId;
  isHeist: boolean;
  startPos: [number, number];
  summary: string;
  rewardCash: number;
  timeLimit: number; // seconds, 0 = none
  introDialogue: DialogueLine[];
  outroDialogue: DialogueLine[];
}

export interface PhoneMessage {
  id: string;
  sender: string;
  subject: string;
  body: string;
  time: string;
  unread: boolean;
}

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
  heading: number;
  label: string;
}

export interface ShopMarker {
  id: string;
  type: ShopType;
  name: string;
  x: number;
  z: number;
  color: string;
}

export interface RadarBlip {
  x: number;
  z: number;
  type:
    | 'police'
    | 'swat'
    | 'helicopter'
    | 'enemy'
    | 'mission'
    | 'heist'
    | 'shop'
    | 'cash'
    | 'supercar'
    | 'boat'
    | 'chopper'
    | 'waypoint'
    | 'checkpoint';
  label?: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: 'driving' | 'onfoot';
  activeChar: CharacterId;
  activeCharName: string;
  specialCharge: number; // 0..100
  specialActive: boolean;
  skillName: string;

  speedMph: number;
  altitude: number;
  gear: number;
  rpmRatio: number;
  nitro: number;
  vehicleHealth: number; // 0..100
  health: number; // 0..100
  armor: number; // 0..100
  cash: number;

  wantedStars: number;
  policeAlert: boolean;
  district: string;
  vehicleName: string;
  vehicleKind: VehicleKind | null;
  nearVehiclePrompt: string | null;
  nearShopPrompt: { type: ShopType; name: string } | null;
  nearMissionPrompt: { id: string; title: string; isHeist: boolean } | null;

  weapon: WeaponId;
  weapons: WeaponSlotState[];
  reloading: boolean;
  aiming: boolean;
  inCover: boolean;

  driftPoints: number;
  driftMultiplier: number;
  stuntBanner: string | null;
  subtitle: { speaker: string; text: string } | null;
  cutsceneActive: boolean;

  activeMissionId: string | null;
  activeMissionTitle: string | null;
  missionObjective: string | null;
  missionTimer: number | null;
  completedMissions: string[];
  failReason: string | null;

  raceActive: boolean;
  raceCheckpoint: number;
  raceTotalCheckpoints: number;
  raceTimer: number;

  timeOfDay: TimeOfDay;
  weather: WeatherType;
  quality: GraphicsQuality;
  radioStation: RadioStation;
  cameraMode: CameraMode;

  playerX: number;
  playerZ: number;
  playerHeading: number;
  waypoint: [number, number] | null;
  blips: RadarBlip[];

  messages: PhoneMessage[];
  unreadCount: number;
  bestCash: number;
  bestDrift: number;
  bestRaceTime: number | null;
}
