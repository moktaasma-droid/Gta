import React, { useEffect, useRef, useState } from 'react';
import { PalmCoastEngine } from './game/engine';
import { CHARACTERS, INITIAL_MESSAGES } from './game/story';
import {
  GraphicsQuality,
  HudSnapshot,
  ShopType,
  TimeOfDay,
  WeaponId,
  WeatherType,
} from './game/types';
import { GameHud } from './components/GameHud';
import { WeaponWheel } from './components/WeaponWheel';
import { CharacterWheel } from './components/CharacterWheel';
import { InGamePhone } from './components/InGamePhone';
import { FullMapModal } from './components/FullMapModal';
import { ShopModal } from './components/ShopModal';

type ActiveModal =
  | null
  | 'weapons'
  | 'characters'
  | 'phone'
  | 'map'
  | { shop: ShopType };

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'driving',
  activeChar: 'mateo',
  activeCharName: CHARACTERS.mateo.name,
  specialCharge: 100,
  specialActive: false,
  skillName: CHARACTERS.mateo.skillName,
  speedMph: 0,
  altitude: 0,
  gear: 1,
  rpmRatio: 0,
  nitro: 100,
  vehicleHealth: 100,
  health: 100,
  armor: 50,
  cash: 2500,
  wantedStars: 0,
  policeAlert: false,
  district: 'Ocean Drive',
  vehicleName: 'Valkyrie GT',
  vehicleKind: 'supercar',
  nearVehiclePrompt: null,
  nearShopPrompt: null,
  nearMissionPrompt: null,
  weapon: 'pistol',
  weapons: [
    { id: 'fists', owned: true, ammoInMag: 0, reserveAmmo: 0 },
    { id: 'pistol', owned: true, ammoInMag: 12, reserveAmmo: 72 },
    { id: 'shotgun', owned: false, ammoInMag: 8, reserveAmmo: 24 },
    { id: 'smg', owned: false, ammoInMag: 30, reserveAmmo: 90 },
    { id: 'rifle', owned: false, ammoInMag: 30, reserveAmmo: 120 },
    { id: 'sniper', owned: false, ammoInMag: 5, reserveAmmo: 20 },
    { id: 'grenade', owned: false, ammoInMag: 1, reserveAmmo: 5 },
  ],
  reloading: false,
  aiming: false,
  inCover: false,
  driftPoints: 0,
  driftMultiplier: 1,
  stuntBanner: null,
  subtitle: null,
  cutsceneActive: false,
  activeMissionId: null,
  activeMissionTitle: null,
  missionObjective: null,
  missionTimer: null,
  completedMissions: [],
  failReason: null,
  raceActive: false,
  raceCheckpoint: 1,
  raceTotalCheckpoints: 6,
  raceTimer: 0,
  timeOfDay: 'sunset',
  weather: 'clear',
  quality: 'high',
  radioStation: 'off',
  cameraMode: 'chase',
  playerX: -200,
  playerZ: -68,
  playerHeading: 0,
  waypoint: null,
  blips: [],
  messages: INITIAL_MESSAGES,
  unreadCount: INITIAL_MESSAGES.filter((m) => m.unread).length,
  bestCash: 2500,
  bestDrift: 0,
  bestRaceTime: null,
};

const WEAPON_KEYS: Record<string, WeaponId> = {
  Digit1: 'fists',
  Digit2: 'pistol',
  Digit3: 'shotgun',
  Digit4: 'smg',
  Digit5: 'rifle',
  Digit6: 'sniper',
  Digit7: 'grenade',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PalmCoastEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [showTouch, setShowTouch] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissPortraitTip, setDismissPortraitTip] = useState(false);

  const hudPhaseRef = useRef(hud.phase);
  const vehicleKindRef = useRef(hud.vehicleKind);
  hudPhaseRef.current = hud.phase;
  vehicleKindRef.current = hud.vehicleKind;

  useEffect(() => {
    const checkViewport = () => {
      const hasTouch =
        'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
      const smallScreen = window.innerWidth < 1024;
      if (hasTouch || smallScreen) {
        setShowTouch(true);
      }
      setIsPortraitMobile(
        (hasTouch || smallScreen) && window.innerHeight > window.innerWidth
      );
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new PalmCoastEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      (shopType) => {
        setActiveModal({ shop: shopType });
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setModalPaused(activeModal !== null);
  }, [activeModal]);

  useEffect(() => {
    if (activeModal === 'phone') {
      engineRef.current?.markMessagesRead();
    }
  }, [activeModal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hudPhaseRef.current !== 'playing') return;

      if (e.code === 'Tab') {
        e.preventDefault();
        setActiveModal((prev) => (prev === 'characters' ? null : 'characters'));
      } else if (e.code === 'KeyP') {
        setActiveModal((prev) => (prev === 'phone' ? null : 'phone'));
      } else if (e.code === 'KeyM') {
        setActiveModal((prev) => (prev === 'map' ? null : 'map'));
      } else if (
        e.code === 'KeyU' ||
        (e.code === 'KeyE' && vehicleKindRef.current !== 'helicopter')
      ) {
        setActiveModal((prev) => (prev === 'weapons' ? null : 'weapons'));
      } else if (e.code === 'KeyN') {
        if (engineRef.current) setMuted(engineRef.current.toggleMute());
      } else if (WEAPON_KEYS[e.code]) {
        engineRef.current?.selectWeapon(WEAPON_KEYS[e.code]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleMute = () => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  };

  const handleSetTimeOfDay = (tod: TimeOfDay) => {
    engineRef.current?.setTimeOfDay(tod);
  };

  const handleSetWeather = (w: WeatherType) => {
    engineRef.current?.setWeather(w);
  };

  const handleSetQuality = (q: GraphicsQuality) => {
    engineRef.current?.setQuality(q);
  };

  const isFailedState =
    hud.phase === 'busted' ||
    hud.phase === 'wasted' ||
    hud.phase === 'mission_failed';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 select-none">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle Non-Blocking Landscape Recommendation on Mobile Portrait */}
      {isPortraitMobile && !dismissPortraitTip && (
        <div
          className="fixed top-2 right-3 left-3 z-50 flex items-center justify-between rounded-xl border border-amber-400/50 px-3 py-2 text-xs text-amber-100 shadow-xl"
          style={{ backgroundColor: 'rgba(18, 14, 6, 0.92)' }}
        >
          <span>Rotate phone to Landscape mode for optimal controls & HUD</span>
          <button
            type="button"
            onClick={() => setDismissPortraitTip(true)}
            className="ml-3 rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-slate-950"
          >
            OK
          </button>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {hud.phase === 'title' && (
        <div
          className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-10"
          style={{
            background:
              'linear-gradient(90deg, rgba(7,10,18,0.88) 0%, rgba(7,10,18,0.52) 52%, rgba(7,10,18,0.14) 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-hud text-xs font-medium tracking-widest text-amber-300/90">
              PALM COAST · STORY, HEISTS & OPEN WORLD
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['sunset', 'midnight', 'daylight'] as const).map((tod) => (
                <button
                  key={tod}
                  type="button"
                  onClick={() => handleSetTimeOfDay(tod)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                    hud.timeOfDay === tod
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-white/15 bg-slate-900/85 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {tod}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  handleSetQuality(hud.quality === 'high' ? 'mobile' : 'high')
                }
                className="rounded-md border border-emerald-400/35 bg-slate-900/85 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-slate-800"
              >
                {hud.quality === 'high' ? 'Ultra 4K' : 'Mobile 60FPS'}
              </button>
            </div>
          </div>

          <div className="max-w-xl">
            <svg
              viewBox="0 0 540 148"
              className="w-full max-w-[420px] drop-shadow-2xl"
              aria-label="Palm Coast"
            >
              <defs>
                <linearGradient id="palmGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="52%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#ec4899" />
                </linearGradient>
              </defs>
              <text
                x="4"
                y="72"
                fill="url(#palmGrad)"
                fontFamily="'Chakra Petch', sans-serif"
                fontWeight="700"
                fontStyle="italic"
                fontSize="78"
                letterSpacing="3"
              >
                PALM COAST
              </text>
              <rect x="6" y="88" width="142" height="5" fill="#22d3ee" rx="2" />
              <text
                x="162"
                y="96"
                fill="#e2e8f0"
                fontFamily="'Plus Jakarta Sans', sans-serif"
                fontWeight="600"
                fontSize="17"
                letterSpacing="4"
              >
                SYNDICATE EDITION
              </text>
            </svg>

            <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-200/90 sm:text-sm">
              Switch between 3 hardened criminals, pull off the Solaris Bank Gold Heist,
              commandeer supercars, superbikes, speedboats, and helicopters, and survive 5-star
              SWAT lockdowns.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="font-display rounded-lg bg-amber-500 px-8 py-3 text-sm font-bold tracking-wider text-slate-950 shadow-xl transition-transform hover:bg-amber-400 active:scale-95 sm:text-base"
              >
                ENTER PALM COAST
              </button>

              {hud.completedMissions.length > 0 && (
                <div className="text-xs text-slate-300 tabular-nums">
                  <span>Missions {hud.completedMissions.length}/3</span>
                  <span className="mx-2 text-slate-500">·</span>
                  <span>Best Cash ${hud.bestCash.toLocaleString()}</span>
                </div>
              )}
            </div>
          </div>

          <div className="font-mono-hud text-[11px] text-slate-300/90 sm:text-xs">
            WASD Move/Drive · Click Shoot · Right-Click Aim · Q Cover · F Steal/Exit · Tab Crew · E Weapons · P Phone · M Map · X Skill
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          showTouch={showTouch}
          onToggleTouch={() => setShowTouch((v) => !v)}
          onToggleMute={handleToggleMute}
          onTogglePause={() => engineRef.current?.togglePause()}
          onOpenPhone={() => setActiveModal('phone')}
          onOpenMap={() => setActiveModal('map')}
          onOpenWeapons={() => setActiveModal('weapons')}
          onOpenCharacters={() => setActiveModal('characters')}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onCycleRadio={() => engineRef.current?.cycleRadio()}
          onTriggerAction={(code) => engineRef.current?.triggerAction(code)}
          onTouchInput={(patch) => engineRef.current?.setTouchInput(patch)}
          onCameraDrag={(dx, dy) => engineRef.current?.rotateOrbitCamera(dx, dy)}
          onOpenShop={() => {
            if (hud.nearShopPrompt) setActiveModal({ shop: hud.nearShopPrompt.type });
          }}
        />
      )}

      {/* GAMEPLAY OVERLAY MODALS */}
      {hud.phase === 'playing' && activeModal === 'weapons' && (
        <WeaponWheel
          activeWeapon={hud.weapon}
          weapons={hud.weapons}
          onSelect={(id) => engineRef.current?.selectWeapon(id)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {hud.phase === 'playing' && activeModal === 'characters' && (
        <CharacterWheel
          activeChar={hud.activeChar}
          onSwitch={(id) => engineRef.current?.switchCharacter(id)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {hud.phase === 'playing' && activeModal === 'phone' && (
        <InGamePhone
          hud={hud}
          onClose={() => setActiveModal(null)}
          onSetWaypoint={(coords) => engineRef.current?.setWaypoint(coords)}
          onStartMission={(id) => engineRef.current?.startMissionById(id)}
          onSetTimeOfDay={handleSetTimeOfDay}
          onSetWeather={handleSetWeather}
          onSetQuality={handleSetQuality}
          onCycleRadio={() => engineRef.current?.cycleRadio()}
        />
      )}

      {hud.phase === 'playing' && activeModal === 'map' && (
        <FullMapModal
          hud={hud}
          onSetWaypoint={(coords) => engineRef.current?.setWaypoint(coords)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {hud.phase === 'playing' &&
        activeModal !== null &&
        typeof activeModal === 'object' &&
        'shop' in activeModal && (
          <ShopModal
            shopType={activeModal.shop}
            hud={hud}
            onClose={() => setActiveModal(null)}
            onBuyWeaponOrAmmo={(id) => engineRef.current?.buyWeaponOrAmmo(id)}
            onBuyArmor={() => engineRef.current?.buyBodyArmor()}
            onRepairRespray={(hex) => engineRef.current?.repairAndRespray(hex)}
            onUpgradeEngine={() => engineRef.current?.upgradeEngine()}
            onSetOutfit={(j, p) => engineRef.current?.setOutfitColors(j, p)}
            onRestSafehouse={() => engineRef.current?.restAtSafehouse()}
          />
        )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(6, 9, 16, 0.84)' }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
            <h2 className="font-display text-3xl font-bold tracking-wide text-white">PAUSED</h2>
            <p className="mt-1 text-xs text-slate-400">
              {hud.district} · {hud.activeCharName} · ${hud.cash.toLocaleString()} Cash
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2.5 text-xs text-slate-300 tabular-nums">
              <div className="rounded-lg border border-white/10 bg-slate-950 p-3">
                <div className="text-slate-400">Best Cash</div>
                <div className="mt-0.5 font-display text-base font-bold text-emerald-400">
                  ${hud.bestCash.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-950 p-3">
                <div className="text-slate-400">Best Drift</div>
                <div className="mt-0.5 font-display text-base font-bold text-sky-400">
                  {hud.bestDrift.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-950 p-3">
                <div className="text-slate-400">Heists/Jobs</div>
                <div className="mt-0.5 font-display text-base font-bold text-amber-400">
                  {hud.completedMissions.length}/3
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  handleSetQuality(hud.quality === 'high' ? 'mobile' : 'high')
                }
                className="rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-slate-800"
              >
                Quality: {hud.quality === 'high' ? 'Ultra 4K Bloom' : 'Mobile 60FPS'}
              </button>
              <button
                type="button"
                onClick={() => setShowTouch((v) => !v)}
                className="rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-slate-800"
              >
                Touch Controls: {showTouch ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="mt-4 text-xs leading-relaxed text-slate-400">
              WASD Move/Drive · Drag/Right-Click Look & Aim · Left-Click Shoot · Q Cover · F Enter/Hijack · Tab Switch Crew · E Weapons · P Phone · M Map · X Special Skill
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="font-display flex-1 rounded-lg bg-amber-500 py-2.5 text-sm font-bold tracking-wide text-slate-950 hover:bg-amber-400"
              >
                RESUME
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                className="rounded-lg border border-white/15 bg-slate-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
              >
                {muted ? 'Unmute' : 'Mute'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BUSTED / WASTED / MISSION FAILED MODAL */}
      {isFailedState && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(18, 6, 10, 0.86)' }}
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-7 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-bold tracking-wider text-rose-500">
              {hud.phase === 'wasted'
                ? 'WASTED'
                : hud.phase === 'mission_failed'
                ? 'MISSION FAILED'
                : 'BUSTED'}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {hud.failReason ||
                (hud.phase === 'wasted'
                  ? 'Critical injuries sustained in combat.'
                  : 'Palm Coast PD boxed you in.')}
            </p>
            <div className="mt-5 rounded-lg border border-white/10 bg-slate-950 p-3 text-xs text-slate-300">
              Hospital / Bail Deduction:{' '}
              <span className="font-bold text-rose-400">-$500</span>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.recoverAfterFail()}
              className="font-display mt-6 w-full rounded-lg bg-rose-500 py-3 text-sm font-bold tracking-wider text-white hover:bg-rose-400"
            >
              RESPAWN AT SAFEHOUSE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
