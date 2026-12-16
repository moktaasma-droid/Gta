import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Pause,
  Sun,
  Moon,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CameraMode, HudSnapshot, TimeOfDay } from '../game/types';
import { MinimapRadar } from './MinimapRadar';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  paintColor: string;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onCycleCamera: () => void;
  onSetPaintColor: (hex: string) => void;
  onTouchInput: (patch: { throttle?: number; steer?: number; brake?: boolean; boost?: boolean }) => void;
  onTriggerAction: (code: string) => void;
}

const PAINT_SWATCHES = [
  { name: 'Solaris Orange', hex: '#f97316' },
  { name: 'Miami Cyan', hex: '#06b6d4' },
  { name: 'Crimson Rosso', hex: '#dc2626' },
  { name: 'Midnight Violet', hex: '#8b5cf6' },
  { name: 'Pearl White', hex: '#f1f5f9' },
  { name: 'Obsidian', hex: '#1e293b' },
];

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  low: 'Low Bumper',
  hood: 'Hood Cam',
  orbit: 'Wide Orbit',
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  paintColor,
  onToggleMute,
  onTogglePause,
  onSetTimeOfDay,
  onCycleCamera,
  onSetPaintColor,
  onTouchInput,
  onTriggerAction,
}) => {
  const [dockOpen, setDockOpen] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* TOP BAR ROW */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left District & Active Race Timer */}
        <div className="flex flex-col gap-1.5">
          <div
            className="rounded-lg border border-white/10 px-3 py-1.5"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.84)' }}
          >
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <span className="font-display text-sm font-bold tracking-wide text-white">
                {hud.district}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="text-amber-400">{hud.vehicleName}</span>
            </div>
          </div>

          {hud.raceActive && (
            <div
              className="rounded-lg border border-cyan-400/35 px-3 py-1.5"
              style={{ backgroundColor: 'rgba(8, 25, 40, 0.88)' }}
            >
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-cyan-300">Coastal Circuit</span>
                <span className="font-mono-hud font-bold text-white">
                  Gate {hud.raceCheckpoint}/{hud.raceTotalCheckpoints}
                </span>
                <span className="font-mono-hud text-amber-300">
                  {hud.raceTimer.toFixed(1)}s
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Top-Center Dynamic Stunt / Drift / Prompt Banner */}
        <div className="flex flex-col items-center gap-2">
          {hud.stuntBanner && (
            <div
              className="rounded-lg border border-amber-400/40 px-4 py-1.5 text-center shadow-lg"
              style={{ backgroundColor: 'rgba(12, 16, 26, 0.9)' }}
            >
              <span className="font-display text-sm font-bold tracking-wide text-amber-300">
                {hud.stuntBanner}
              </span>
            </div>
          )}

          {hud.driftPoints > 40 && (
            <div
              className="rounded-lg border border-sky-400/40 px-3.5 py-1 text-center"
              style={{ backgroundColor: 'rgba(10, 15, 26, 0.88)' }}
            >
              <span className="font-display text-base font-bold text-sky-300 tabular-nums">
                Drift {hud.driftPoints.toLocaleString()} ×{hud.driftMultiplier}
              </span>
            </div>
          )}

          {hud.nearVehiclePrompt && (
            <button
              type="button"
              onClick={() => onTriggerAction('KeyF')}
              className="pointer-events-auto rounded-lg border border-emerald-400/50 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 transition-transform active:scale-95"
              style={{ backgroundColor: 'rgba(6, 28, 22, 0.92)' }}
            >
              {hud.nearVehiclePrompt}
            </button>
          )}
        </div>

        {/* Top-Right GTA Wanted Stars & Cash Cluster */}
        <div className="flex flex-col items-end gap-1.5">
          {/* Wanted Level Stars */}
          <div
            className="flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.84)' }}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= hud.wantedStars;
              return (
                <svg
                  key={star}
                  width="18"
                  height="18"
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

          {/* Cash Readout */}
          <div
            className="rounded-lg border border-white/10 px-3 py-1"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.84)' }}
          >
            <span className="font-display text-xl font-bold tracking-tight text-emerald-400 tabular-nums">
              ${hud.cash.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Radar (Left), Collapsible Controls Dock (Center), Speedometer (Right) */}
      <div className="flex items-end justify-between gap-4">
        <MinimapRadar hud={hud} />

        {/* Collapsible Center Control Dock (Zero Viewport Occlusion) */}
        <div className="pointer-events-auto flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 px-3 py-1 text-xs font-medium text-slate-200 transition-colors hover:text-white"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.88)' }}
          >
            {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            <span>{dockOpen ? 'Hide Controls' : 'Controls & Paint'}</span>
          </button>

          {dockOpen && (
            <div
              className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-white/15 px-4 py-2.5 shadow-2xl"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.92)' }}
            >
              {/* Time of Day Segmented Buttons */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                {(
                  [
                    ['sunset', 'Sunset', Sunset],
                    ['midnight', 'Midnight', Moon],
                    ['daylight', 'Day', Sun],
                  ] as const
                ).map(([tod, label, Icon]) => (
                  <button
                    key={tod}
                    type="button"
                    onClick={() => onSetTimeOfDay(tod)}
                    className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      hud.timeOfDay === tod
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Camera Mode Button */}
              <button
                type="button"
                onClick={onCycleCamera}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 whitespace-nowrap"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                <span>{CAMERA_LABELS[hud.cameraMode]}</span>
              </button>

              {/* Car Paint Swatches */}
              <div className="flex items-center gap-1.5">
                {PAINT_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.name}
                    aria-label={swatch.name}
                    onClick={() => onSetPaintColor(swatch.hex)}
                    className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                      paintColor === swatch.hex ? 'border-white scale-110 ring-2 ring-amber-400/70' : 'border-white/30'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
              </div>

              {/* Enter / Exit Car Button */}
              <button
                type="button"
                onClick={() => onTriggerAction('KeyF')}
                className="rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 whitespace-nowrap"
              >
                {hud.mode === 'driving' ? 'Exit Car (F)' : 'Enter Car (F)'}
              </button>

              {/* Mute & Pause */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="rounded-lg border border-white/15 bg-slate-900 p-1.5 text-slate-200 hover:bg-slate-800"
                >
                  {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
                </button>
                <button
                  type="button"
                  onClick={onTogglePause}
                  aria-label="Pause game"
                  className="rounded-lg border border-white/15 bg-slate-900 p-1.5 text-slate-200 hover:bg-slate-800"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Touch Controls on Small Touch Viewports */}
          <div className="mt-2 flex items-center gap-2 sm:hidden">
            <button
              type="button"
              onTouchStart={() => onTouchInput({ steer: 1 })}
              onTouchEnd={() => onTouchInput({ steer: 0 })}
              className="h-11 w-12 rounded-lg border border-white/20 bg-slate-900/90 text-sm font-bold text-white"
            >
              L
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchInput({ steer: -1 })}
              onTouchEnd={() => onTouchInput({ steer: 0 })}
              className="h-11 w-12 rounded-lg border border-white/20 bg-slate-900/90 text-sm font-bold text-white"
            >
              R
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchInput({ throttle: 1 })}
              onTouchEnd={() => onTouchInput({ throttle: 0 })}
              className="h-11 px-4 rounded-lg border border-emerald-400/30 bg-emerald-950/90 text-xs font-bold text-emerald-200"
            >
              GAS
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchInput({ brake: true })}
              onTouchEnd={() => onTouchInput({ brake: false })}
              className="h-11 px-3 rounded-lg border border-rose-400/30 bg-rose-950/90 text-xs font-bold text-rose-200"
            >
              BRAKE
            </button>
          </div>
        </div>

        {/* Bottom-Right Digital Speedometer & Quick Mute/Pause */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="rounded-lg border border-white/15 px-2.5 py-1.5 text-slate-200 hover:text-white"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.84)' }}
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              aria-label="Pause"
              className="rounded-lg border border-white/15 px-2.5 py-1.5 text-slate-200 hover:text-white"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.84)' }}
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          <div
            className="flex min-w-[138px] flex-col items-end rounded-xl border border-white/15 px-4 py-2.5 shadow-2xl"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.88)' }}
          >
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-4xl font-bold leading-none tracking-tight text-white tabular-nums">
                {hud.speedMph}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                MPH
              </span>
            </div>

            <div className="mt-1.5 flex w-full items-center justify-between gap-2">
              <span className="font-mono-hud text-xs font-bold text-amber-400">
                {hud.mode === 'driving' ? `G${hud.gear}` : 'FOOT'}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.round(hud.rpmRatio * 100)}%`,
                    backgroundColor: hud.rpmRatio > 0.85 ? '#ef4444' : '#f59e0b',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
