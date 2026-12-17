import React from 'react';
import {
  Camera,
  Crosshair,
  Gamepad2,
  Pause,
  Radio,
  Smartphone,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { WEAPONS } from '../game/story';
import { HudSnapshot } from '../game/types';
import { MinimapRadar } from './MinimapRadar';
import { TouchControls } from './TouchControls';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouch: boolean;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenPhone: () => void;
  onOpenMap: () => void;
  onOpenWeapons: () => void;
  onOpenCharacters: () => void;
  onCycleCamera: () => void;
  onCycleRadio: () => void;
  onTriggerAction: (code: string) => void;
  onTouchInput: (patch: Record<string, unknown>) => void;
  onCameraDrag: (dx: number, dy: number) => void;
  onOpenShop: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  showTouch,
  onToggleTouch,
  onToggleMute,
  onTogglePause,
  onOpenPhone,
  onOpenMap,
  onOpenWeapons,
  onOpenCharacters,
  onCycleCamera,
  onCycleRadio,
  onTriggerAction,
  onTouchInput,
  onCameraDrag,
  onOpenShop,
}) => {
  const activeSlot = hud.weapons.find((w) => w.id === hud.weapon);
  const spec = WEAPONS[hud.weapon];

  return (
    <>
      {/* Letterbox Cutscene Bars */}
      {hud.cutsceneActive && (
        <>
          <div className="pointer-events-none fixed top-0 right-0 left-0 z-20 h-14 bg-black" />
          <div className="pointer-events-none fixed right-0 bottom-0 left-0 z-20 h-16 bg-black" />
        </>
      )}

      {/* Subtle On-Foot Aim Crosshair */}
      {hud.mode === 'onfoot' && !hud.cutsceneActive && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div
            className={`rounded-full transition-all ${
              hud.aiming ? 'h-3 w-3 border-2 border-amber-400' : 'h-1.5 w-1.5 bg-white/80'
            }`}
          />
        </div>
      )}

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
        {/* TOP PERIMETER CLUSTER */}
        <div className="flex items-start justify-between gap-3">
          {/* Top-Left: District, Active Character, Mission Objective */}
          <div className="flex flex-col gap-1.5">
            <div
              className="rounded-lg border border-white/15 px-3 py-1.5"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.86)' }}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300">
                <span className="font-display text-sm font-bold text-white">{hud.district}</span>
                <span className="text-slate-500">·</span>
                <span className="text-amber-400">{hud.activeCharName}</span>
                <span className="text-slate-500">·</span>
                <span className="text-sky-300">{hud.vehicleName}</span>
              </div>
            </div>

            {hud.missionObjective && (
              <div
                className="max-w-xs rounded-lg border border-amber-400/40 px-3 py-1.5"
                style={{ backgroundColor: 'rgba(18, 14, 6, 0.9)' }}
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-amber-300">{hud.missionObjective}</span>
                  {hud.missionTimer !== null && (
                    <span className="font-mono-hud font-bold text-rose-400">
                      {Math.ceil(hud.missionTimer)}s
                    </span>
                  )}
                </div>
              </div>
            )}

            {hud.raceActive && (
              <div
                className="rounded-lg border border-cyan-400/35 px-3 py-1 text-xs"
                style={{ backgroundColor: 'rgba(8, 25, 40, 0.88)' }}
              >
                <span className="font-semibold text-cyan-300">Coastal Circuit </span>
                <span className="font-mono-hud text-white">
                  {hud.raceCheckpoint}/{hud.raceTotalCheckpoints} · {hud.raceTimer.toFixed(1)}s
                </span>
              </div>
            )}
          </div>

          {/* Top-Center: Banners & Context Action Prompts */}
          <div className="flex flex-col items-center gap-1.5">
            {hud.stuntBanner && (
              <div
                className="rounded-lg border border-amber-400/40 px-3.5 py-1 text-center"
                style={{ backgroundColor: 'rgba(12, 16, 26, 0.92)' }}
              >
                <span className="font-display text-xs font-bold tracking-wide text-amber-300 sm:text-sm">
                  {hud.stuntBanner}
                </span>
              </div>
            )}

            {hud.driftPoints > 40 && (
              <div
                className="rounded-lg border border-sky-400/40 px-3 py-1"
                style={{ backgroundColor: 'rgba(10, 15, 26, 0.88)' }}
              >
                <span className="font-display text-sm font-bold text-sky-300 tabular-nums">
                  Drift {hud.driftPoints.toLocaleString()} ×{hud.driftMultiplier}
                </span>
              </div>
            )}

            {hud.nearMissionPrompt && (
              <button
                type="button"
                onClick={() => onTriggerAction('KeyB')}
                className="pointer-events-auto rounded-lg border border-amber-400/60 px-3.5 py-1.5 text-xs font-bold text-amber-200 active:scale-95"
                style={{ backgroundColor: 'rgba(24, 18, 6, 0.94)' }}
              >
                Start {hud.nearMissionPrompt.isHeist ? 'HEIST' : 'Mission'}: {hud.nearMissionPrompt.title} (B)
              </button>
            )}

            {hud.nearShopPrompt && (
              <button
                type="button"
                onClick={onOpenShop}
                className="pointer-events-auto rounded-lg border border-purple-400/60 px-3.5 py-1.5 text-xs font-bold text-purple-200 active:scale-95"
                style={{ backgroundColor: 'rgba(20, 10, 34, 0.94)' }}
              >
                Open {hud.nearShopPrompt.name} (G)
              </button>
            )}

            {hud.nearVehiclePrompt && (
              <button
                type="button"
                onClick={() => onTriggerAction('KeyF')}
                className="pointer-events-auto rounded-lg border border-emerald-400/50 px-3.5 py-1.5 text-xs font-bold text-emerald-200 active:scale-95"
                style={{ backgroundColor: 'rgba(6, 28, 22, 0.92)' }}
              >
                {hud.nearVehiclePrompt}
              </button>
            )}
          </div>

          {/* Top-Right: Wanted Stars, Cash, Weapon & Ammo */}
          <div className="flex flex-col items-end gap-1.5">
            <div
              className="flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.86)' }}
            >
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= hud.wantedStars;
                return (
                  <svg
                    key={star}
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill={active ? '#f8fafc' : 'none'}
                    stroke={active ? (hud.policeAlert ? '#ef4444' : '#f8fafc') : '#475569'}
                    strokeWidth="2"
                  >
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenWeapons}
                className="pointer-events-auto flex items-center gap-2 rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-white"
                style={{ backgroundColor: 'rgba(9, 13, 22, 0.86)' }}
              >
                <Crosshair className="h-3.5 w-3.5 text-amber-400" />
                <span>{spec.name}</span>
                {spec.magSize > 0 && activeSlot && (
                  <span className="font-mono-hud text-amber-300">
                    {hud.reloading ? 'RELOAD' : `${activeSlot.ammoInMag}/${activeSlot.reserveAmmo}`}
                  </span>
                )}
              </button>

              <div
                className="rounded-lg border border-white/15 px-3 py-1"
                style={{ backgroundColor: 'rgba(9, 13, 22, 0.86)' }}
              >
                <span className="font-display text-lg font-bold text-emerald-400 tabular-nums">
                  ${hud.cash.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* SUBTITLES FOR CINEMATIC DIALOGUE */}
        {hud.subtitle && (
          <div className="pointer-events-none mx-auto mb-3 max-w-2xl rounded-lg bg-black/85 px-5 py-2.5 text-center shadow-2xl">
            <span className="font-display text-sm font-bold text-amber-400">
              {hud.subtitle.speaker}:{' '}
            </span>
            <span className="text-sm text-white">{hud.subtitle.text}</span>
          </div>
        )}

        {/* BOTTOM PERIMETER CLUSTER */}
        <div className="flex items-end justify-between gap-2">
          <MinimapRadar hud={hud} onOpenMap={onOpenMap} />

          {/* Compact Utility Action Strip (Top-accessible on mobile landscape) */}
          <div
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/15 px-2.5 py-1.5"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.88)' }}
          >
            <button
              type="button"
              onClick={onOpenPhone}
              title="Phone (P)"
              className="relative flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              <Smartphone className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden md:inline">Phone</span>
              {hud.unreadCount > 0 && (
                <span className="ml-0.5 rounded-full bg-rose-500 px-1 text-[9px] font-bold">
                  {hud.unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCharacters}
              title="Switch Character (Tab)"
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
            >
              <Users className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden md:inline">Crew</span>
            </button>

            <button
              type="button"
              onClick={() => onTriggerAction('Skill')}
              title="Special Skill (X)"
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                hud.specialActive ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-amber-300 hover:bg-slate-700'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{hud.skillName}</span>
            </button>

            <button
              type="button"
              onClick={onCycleCamera}
              title="Camera (C)"
              className="rounded-lg bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
            >
              <Camera className="h-4 w-4" />
            </button>

            {hud.mode === 'driving' && (
              <button
                type="button"
                onClick={onCycleRadio}
                title="Car Radio"
                className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1.5 text-xs font-medium text-pink-300 hover:bg-slate-700"
              >
                <Radio className="h-3.5 w-3.5" />
                <span className="uppercase">{hud.radioStation}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTouch}
              title="Toggle Touch Controls"
              className={`rounded-lg p-1.5 ${showTouch ? 'bg-emerald-500/25 text-emerald-300' : 'bg-slate-800 text-slate-300'}`}
            >
              <Gamepad2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title="Mute Audio"
              className="rounded-lg bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              title="Pause (Esc)"
              className="rounded-lg bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* Bottom-Right Digital Speedometer / Altitude / Vehicle Armor */}
          <div
            className="flex min-w-[118px] flex-col items-end rounded-xl border border-white/15 px-3.5 py-2 shadow-2xl"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.88)' }}
          >
            <div className="flex items-baseline gap-1">
              <span className="font-display text-3xl font-bold leading-none text-white tabular-nums">
                {hud.speedMph}
              </span>
              <span className="text-[10px] font-semibold uppercase text-slate-400">MPH</span>
            </div>
            <div className="mt-1 flex w-full items-center justify-between gap-2 text-[10px]">
              <span className="font-mono-hud font-bold text-amber-400">
                {hud.vehicleKind === 'helicopter'
                  ? `${hud.altitude}FT`
                  : hud.mode === 'driving'
                  ? `G${hud.gear}`
                  : 'FOOT'}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
                <div
                  className="h-full"
                  style={{
                    width: `${hud.mode === 'driving' ? hud.vehicleHealth : hud.health}%`,
                    backgroundColor: hud.vehicleHealth > 35 ? '#10b981' : '#ef4444',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dedicated Mobile Landscape Touch Controls Layer */}
      {showTouch && !hud.cutsceneActive && (
        <TouchControls
          hud={hud}
          onTouchInput={onTouchInput}
          onCameraDrag={onCameraDrag}
          onTriggerAction={onTriggerAction}
          onOpenWeapons={onOpenWeapons}
        />
      )}
    </>
  );
};
