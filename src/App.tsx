import React, { useEffect, useRef, useState } from 'react';
import { PalmCoastEngine } from './game/engine';
import { HudSnapshot, TimeOfDay } from './game/types';
import { GameHud } from './components/GameHud';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'driving',
  speedMph: 0,
  gear: 1,
  rpmRatio: 0,
  nitro: 100,
  health: 100,
  cash: 1500,
  wantedStars: 0,
  wantedProgress: 0,
  policeAlert: false,
  district: 'Ocean Drive',
  vehicleName: 'Valkyrie GT',
  vehicleKind: 'supercar',
  nearVehiclePrompt: null,
  driftPoints: 0,
  driftMultiplier: 1,
  airTime: 0,
  stuntBanner: null,
  raceActive: false,
  raceCheckpoint: 1,
  raceTotalCheckpoints: 6,
  raceTimer: 0,
  timeOfDay: 'sunset',
  cameraMode: 'chase',
  playerX: -200,
  playerZ: -68,
  playerHeading: 0,
  blips: [],
  bestCash: 1500,
  bestDrift: 0,
  bestRaceTime: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PalmCoastEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [paintColor, setPaintColor] = useState('#f97316');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new PalmCoastEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleToggleMute = () => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  };

  const handleSetTimeOfDay = (tod: TimeOfDay) => {
    engineRef.current?.setTimeOfDay(tod);
  };

  const handleSetPaint = (hex: string) => {
    setPaintColor(hex);
    engineRef.current?.setPaintColor(hex);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* TITLE SCREEN OVERLAY (Live 3D Panoramic Helicopter Orbit) */}
      {hud.phase === 'title' && (
        <div
          className="fixed inset-0 z-20 flex flex-col justify-between p-8 sm:p-12"
          style={{
            background:
              'linear-gradient(90deg, rgba(7,10,18,0.82) 0%, rgba(7,10,18,0.45) 45%, rgba(7,10,18,0.12) 100%)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-mono-hud text-xs font-medium tracking-widest text-amber-300/90">
              OPEN-WORLD COASTAL METROPOLIS
            </span>
            <div className="flex items-center gap-2">
              {(['sunset', 'midnight', 'daylight'] as const).map((tod) => (
                <button
                  key={tod}
                  type="button"
                  onClick={() => handleSetTimeOfDay(tod)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                    hud.timeOfDay === tod
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-white/15 bg-slate-900/80 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {tod}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Inline SVG Title Lockup & Start CTA */}
          <div className="max-w-xl">
            <svg
              viewBox="0 0 540 148"
              className="w-full max-w-[480px] drop-shadow-2xl"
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
                OCEAN DRIVE · EDITION
              </text>
            </svg>

            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200/90">
              Tear down Ocean Drive at golden hour, hit waterfront stunt ramps, run the 6-gate
              Coastal Circuit, or step out on foot and commandeer any vehicle on the strip.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="font-display rounded-lg bg-amber-500 px-8 py-3.5 text-base font-bold tracking-wider text-slate-950 shadow-xl transition-transform hover:bg-amber-400 active:scale-95"
              >
                ENTER CITY
              </button>

              {hud.bestCash > 1500 && (
                <div className="text-xs text-slate-300 tabular-nums">
                  <span>Best Cash ${hud.bestCash.toLocaleString()}</span>
                  {hud.bestRaceTime !== null && (
                    <>
                      <span className="mx-2 text-slate-500">·</span>
                      <span>Circuit Record {hud.bestRaceTime.toFixed(1)}s</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Single Flat Control-Hint Line */}
          <div className="font-mono-hud text-xs text-slate-300/90">
            WASD Drive / Move · Space Drift / Jump · Shift Nitro / Sprint · F Exit / Steal Car · C Camera · T Time · Esc Pause
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          paintColor={paintColor}
          onToggleMute={handleToggleMute}
          onTogglePause={() => engineRef.current?.togglePause()}
          onSetTimeOfDay={handleSetTimeOfDay}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onSetPaintColor={handleSetPaint}
          onTouchInput={(patch) => engineRef.current?.setTouchInput(patch)}
          onTriggerAction={(code) => engineRef.current?.triggerAction(code)}
        />
      )}

      {/* PAUSE MODAL */}
      {hud.phase === 'paused' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(6, 9, 16, 0.8)' }}
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-7 shadow-2xl">
            <h2 className="font-display text-3xl font-bold tracking-wide text-white">PAUSED</h2>
            <p className="mt-1 text-sm text-slate-400">
              {hud.district} · ${hud.cash.toLocaleString()} Cash
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 text-xs text-slate-300 tabular-nums">
              <div className="rounded-lg border border-white/10 bg-slate-950 p-3">
                <div className="text-slate-400">Best Cash</div>
                <div className="mt-0.5 font-display text-lg font-bold text-emerald-400">
                  ${hud.bestCash.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-950 p-3">
                <div className="text-slate-400">Best Drift</div>
                <div className="mt-0.5 font-display text-lg font-bold text-sky-400">
                  {hud.bestDrift.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-5 text-xs leading-relaxed text-slate-400">
              WASD: Drive / Walk · Space: Handbrake Drift / Jump · Shift: Nitro / Sprint · F: Exit or Steal Car · C: Camera · T: Lighting · R: Unstick
            </div>

            <div className="mt-6 flex items-center gap-3">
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

      {/* BUSTED / WRECKED MODAL */}
      {hud.phase === 'busted' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(18, 6, 10, 0.84)' }}
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-slate-900 p-7 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-bold tracking-wider text-rose-500">
              {hud.health <= 0 ? 'WRECKED' : 'BUSTED'}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {hud.health <= 0
                ? 'Your vehicle sustained critical damage during the chase.'
                : 'Palm Coast PD boxed you in and cleared your wanted sheet.'}
            </p>
            <div className="mt-5 rounded-lg border border-white/10 bg-slate-950 p-3 text-xs text-slate-300">
              Impound & Bail Fee: <span className="font-bold text-rose-400">-$500</span>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.bailOut()}
              className="font-display mt-6 w-full rounded-lg bg-rose-500 py-3 text-sm font-bold tracking-wider text-white hover:bg-rose-400"
            >
              RETURN TO OCEAN DRIVE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
