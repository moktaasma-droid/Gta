import React, { useRef, useState } from 'react';
import { Crosshair, Flame, Shield, ArrowUp, ArrowDown } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  onTouchInput: (patch: {
    joyX?: number;
    joyY?: number;
    steer?: number;
    throttle?: number;
    brake?: boolean;
    boost?: boolean;
    shoot?: boolean;
    sprint?: boolean;
    heliUp?: boolean;
    heliDown?: boolean;
  }) => void;
  onCameraDrag: (dx: number, dy: number) => void;
  onTriggerAction: (code: string) => void;
  onOpenWeapons: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  hud,
  onTouchInput,
  onCameraDrag,
  onTriggerAction,
  onOpenWeapons,
}) => {
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const camOrigin = useRef<{ x: number; y: number } | null>(null);

  const handleJoyStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(t.clientX, t.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!joyOrigin.current) return;
    const t = e.touches[0];
    updateJoy(t.clientX, t.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    if (!joyOrigin.current) return;
    const maxR = 42;
    let dx = cx - joyOrigin.current.x;
    let dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobPos({ x: dx, y: dy });
    onTouchInput({ joyX: dx / maxR, joyY: dy / maxR });
  };

  const handleJoyEnd = () => {
    joyOrigin.current = null;
    setKnobPos({ x: 0, y: 0 });
    onTouchInput({ joyX: 0, joyY: 0 });
  };

  const handleCamTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    camOrigin.current = { x: t.clientX, y: t.clientY };
  };

  const handleCamTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!camOrigin.current) return;
    const t = e.changedTouches[0];
    onCameraDrag(t.clientX - camOrigin.current.x, t.clientY - camOrigin.current.y);
    camOrigin.current = { x: t.clientX, y: t.clientY };
  };

  const handleCamTouchEnd = () => {
    camOrigin.current = null;
  };

  const isHeli = hud.vehicleKind === 'helicopter';

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      {/* Right-Half Invisible 360 Camera Drag Surface */}
      <div
        className="pointer-events-auto fixed top-16 right-0 bottom-32 left-1/2"
        onTouchStart={handleCamTouchStart}
        onTouchMove={handleCamTouchMove}
        onTouchEnd={handleCamTouchEnd}
      />

      {/* LEFT SIDE CONTROLS */}
      {hud.mode === 'onfoot' ? (
        /* Analog Virtual Joystick for Walking/Running */
        <div
          className="pointer-events-auto fixed bottom-40 left-5 flex h-28 w-28 items-center justify-center rounded-full border-2 border-white/25 touch-none"
          style={{ backgroundColor: 'rgba(10, 14, 24, 0.55)' }}
          onTouchStart={handleJoyStart}
          onTouchMove={handleJoyMove}
          onTouchEnd={handleJoyEnd}
        >
          <div
            className="h-11 w-11 rounded-full border border-white/50 shadow-lg"
            style={{
              backgroundColor: 'rgba(248, 250, 252, 0.85)',
              transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
            }}
          />
        </div>
      ) : (
        /* Steering Left / Right Pads for Vehicles */
        <div className="pointer-events-auto fixed bottom-40 left-4 flex items-center gap-2.5 touch-none">
          <button
            type="button"
            onTouchStart={() => onTouchInput({ steer: 1 })}
            onTouchEnd={() => onTouchInput({ steer: 0 })}
            className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 text-lg font-bold text-white active:bg-amber-500 active:text-slate-950"
            style={{ backgroundColor: 'rgba(10, 14, 24, 0.72)' }}
          >
            ◀
          </button>
          <button
            type="button"
            onTouchStart={() => onTouchInput({ steer: -1 })}
            onTouchEnd={() => onTouchInput({ steer: 0 })}
            className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 text-lg font-bold text-white active:bg-amber-500 active:text-slate-950"
            style={{ backgroundColor: 'rgba(10, 14, 24, 0.72)' }}
          >
            ▶
          </button>
        </div>
      )}

      {/* RIGHT SIDE ACTION BUTTONS (Landscape Ergonomic Layout) */}
      {hud.mode === 'onfoot' ? (
        <div className="pointer-events-auto fixed right-4 bottom-24 flex flex-col items-end gap-2 touch-none">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenWeapons}
              className="h-11 rounded-xl border border-white/20 px-3 text-xs font-bold text-amber-300"
              style={{ backgroundColor: 'rgba(10, 14, 24, 0.78)' }}
            >
              WEAPONS
            </button>
            <button
              type="button"
              onTouchStart={() => onTriggerAction('CoverToggle')}
              onClick={() => onTriggerAction('CoverToggle')}
              className={`flex h-11 w-14 items-center justify-center rounded-xl border text-xs font-bold ${
                hud.inCover ? 'border-sky-400 bg-sky-500/30 text-sky-200' : 'border-white/20 text-slate-200'
              }`}
              style={{ backgroundColor: hud.inCover ? undefined : 'rgba(10, 14, 24, 0.78)' }}
            >
              <Shield className="h-4 w-4" />
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchInput({ sprint: true })}
              onTouchEnd={() => onTouchInput({ sprint: false })}
              className="h-11 rounded-xl border border-white/20 px-3 text-xs font-bold text-white active:bg-amber-500 active:text-slate-950"
              style={{ backgroundColor: 'rgba(10, 14, 24, 0.78)' }}
            >
              SPRINT
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onTouchStart={() => onTriggerAction('AimToggle')}
              onClick={() => onTriggerAction('AimToggle')}
              className={`flex h-12 w-12 items-center justify-center rounded-full border ${
                hud.aiming ? 'border-amber-400 bg-amber-500/30 text-amber-200' : 'border-white/25 text-white'
              }`}
              style={{ backgroundColor: hud.aiming ? undefined : 'rgba(10, 14, 24, 0.78)' }}
            >
              <Crosshair className="h-5 w-5" />
            </button>
            <button
              type="button"
              onTouchStart={() => onTriggerAction('Space')}
              onClick={() => onTriggerAction('Space')}
              className="flex h-12 w-14 items-center justify-center rounded-full border border-white/25 text-xs font-bold text-white active:bg-sky-500"
              style={{ backgroundColor: 'rgba(10, 14, 24, 0.78)' }}
            >
              JUMP
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchInput({ shoot: true })}
              onTouchEnd={() => onTouchInput({ shoot: false })}
              onClick={() => onTriggerAction('Shoot')}
              className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-rose-400/70 bg-rose-600/85 text-xs font-bold text-white active:scale-95"
            >
              SHOOT
            </button>
          </div>
        </div>
      ) : (
        <div className="pointer-events-auto fixed right-4 bottom-24 flex flex-col items-end gap-2 touch-none">
          <div className="flex items-center gap-2">
            {isHeli ? (
              <>
                <button
                  type="button"
                  onTouchStart={() => onTouchInput({ heliUp: true })}
                  onTouchEnd={() => onTouchInput({ heliUp: false })}
                  className="flex h-12 w-14 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-900/80 text-white"
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onTouchStart={() => onTouchInput({ heliDown: true })}
                  onTouchEnd={() => onTouchInput({ heliDown: false })}
                  className="flex h-12 w-14 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-900/80 text-white"
                >
                  <ArrowDown className="h-5 w-5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onTouchStart={() => onTouchInput({ boost: true })}
                onTouchEnd={() => onTouchInput({ boost: false })}
                className="flex h-12 w-14 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-900/85 text-sky-200 active:bg-sky-400 active:text-slate-950"
              >
                <Flame className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onTriggerAction('KeyF')}
              className="h-12 rounded-xl border border-white/25 px-3 text-xs font-bold text-white"
              style={{ backgroundColor: 'rgba(10, 14, 24, 0.8)' }}
            >
              EXIT
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onTouchStart={() => onTouchInput({ throttle: -1, brake: true })}
              onTouchEnd={() => onTouchInput({ throttle: 0, brake: false })}
              className="flex h-16 w-16 items-center justify-center rounded-2xl border border-rose-400/50 bg-rose-950/85 text-xs font-bold text-rose-200 active:bg-rose-500 active:text-white"
            >
              BRAKE
            </button>
            <button
              type="button"
              onTouchStart={() => onTouchInput({ throttle: 1 })}
              onTouchEnd={() => onTouchInput({ throttle: 0 })}
              className="flex h-16 w-20 items-center justify-center rounded-2xl border border-emerald-400/50 bg-emerald-950/85 text-xs font-bold text-emerald-200 active:bg-emerald-500 active:text-slate-950"
            >
              GAS
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
