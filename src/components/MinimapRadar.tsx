import React from 'react';
import { HudSnapshot } from '../game/types';
import { ROAD_COORDS } from '../game/world';

interface MinimapRadarProps {
  hud: HudSnapshot;
  onOpenMap: () => void;
}

export const MinimapRadar: React.FC<MinimapRadarProps> = ({ hud, onOpenMap }) => {
  const size = 134;
  const center = size / 2;
  const scale = 0.31;

  const cos = Math.cos(hud.playerHeading);
  const sin = Math.sin(hud.playerHeading);

  const toRadar = (wx: number, wz: number) => {
    const dx = wx - hud.playerX;
    const dz = wz - hud.playerZ;
    return {
      x: center + (dx * cos - dz * sin) * scale,
      y: center + (dx * sin + dz * cos) * scale,
    };
  };

  const oNW = toRadar(-900, -900);
  const oNE = toRadar(-220, -900);
  const oSE = toRadar(-220, 900);
  const oSW = toRadar(-900, 900);
  const oceanPoints = `${oNW.x},${oNW.y} ${oNE.x},${oNE.y} ${oSE.x},${oSE.y} ${oSW.x},${oSW.y}`;

  const wpPos = hud.waypoint ? toRadar(hud.waypoint[0], hud.waypoint[1]) : null;

  return (
    <div className="pointer-events-auto flex flex-col gap-1">
      <button
        type="button"
        onClick={onOpenMap}
        title="Open City Map & GPS"
        className="relative overflow-hidden rounded-xl border border-white/20 shadow-2xl transition-transform active:scale-95"
        style={{ width: size, height: size, backgroundColor: 'rgba(10, 14, 24, 0.9)' }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
          <polygon points={oceanPoints} fill="#0c4a6e" opacity="0.85" />

          {ROAD_COORDS.map((coord) => {
            const vA = toRadar(coord, -240);
            const vB = toRadar(coord, 240);
            const hA = toRadar(-240, coord);
            const hB = toRadar(240, coord);
            return (
              <g key={coord}>
                <line x1={vA.x} y1={vA.y} x2={vB.x} y2={vB.y} stroke="#475569" strokeWidth="5.5" strokeLinecap="round" />
                <line x1={hA.x} y1={hA.y} x2={hB.x} y2={hB.y} stroke="#475569" strokeWidth="5.5" strokeLinecap="round" />
              </g>
            );
          })}

          {/* GPS Waypoint Line */}
          {wpPos && (
            <line
              x1={center}
              y1={center}
              x2={wpPos.x}
              y2={wpPos.y}
              stroke="#d946ef"
              strokeWidth="2.4"
              strokeDasharray="4 3"
            />
          )}

          {hud.blips.map((blip, idx) => {
            const pos = toRadar(blip.x, blip.z);
            const dx = pos.x - center;
            const dy = pos.y - center;
            const dist = Math.hypot(dx, dy);
            const maxR = center - 8;
            const bx = dist > maxR ? center + (dx / dist) * maxR : pos.x;
            const by = dist > maxR ? center + (dy / dist) * maxR : pos.y;

            if (blip.type === 'waypoint') {
              return <circle key={`wp-${idx}`} cx={bx} cy={by} r="4.5" fill="#d946ef" stroke="#fff" strokeWidth="1.2" />;
            }
            if (blip.type === 'heist') {
              return (
                <g key={`h-${idx}`}>
                  <circle cx={bx} cy={by} r="5.5" fill="#10b981" stroke="#fff" strokeWidth="1" />
                  <text x={bx} y={by + 3} fontSize="7" fontWeight="bold" fill="#052e16" textAnchor="middle">H</text>
                </g>
              );
            }
            if (blip.type === 'mission') {
              return (
                <g key={`m-${idx}`}>
                  <circle cx={bx} cy={by} r="5" fill="#f59e0b" stroke="#0f172a" strokeWidth="1" />
                  <text x={bx} y={by + 2.8} fontSize="6.5" fontWeight="bold" fill="#0f172a" textAnchor="middle">M</text>
                </g>
              );
            }
            if (blip.type === 'enemy') {
              return <circle key={`en-${idx}`} cx={bx} cy={by} r="3" fill="#ef4444" stroke="#000" strokeWidth="0.7" />;
            }
            if (blip.type === 'police' || blip.type === 'swat' || blip.type === 'helicopter') {
              return (
                <circle
                  key={`cop-${idx}`}
                  cx={bx}
                  cy={by}
                  r={hud.policeAlert ? 3.8 : 2.6}
                  fill={hud.policeAlert ? '#ef4444' : '#3b82f6'}
                  stroke="#fff"
                  strokeWidth="0.9"
                />
              );
            }
            if (blip.type === 'shop') {
              return <rect key={`sh-${idx}`} x={bx - 2.5} y={by - 2.5} width="5" height="5" fill="#a855f7" stroke="#fff" strokeWidth="0.6" />;
            }
            if (blip.type === 'checkpoint') {
              return <circle key={`cp-${idx}`} cx={bx} cy={by} r="4.2" fill="none" stroke="#22d3ee" strokeWidth="1.8" />;
            }
            if (blip.type === 'cash') {
              return <rect key={`c-${idx}`} x={bx - 2} y={by - 2} width="4" height="4" fill="#10b981" />;
            }
            return null;
          })}

          <polygon
            points={`${center},${center - 6.5} ${center - 4.5},${center + 4.5} ${center},${center + 2} ${center + 4.5},${center + 4.5}`}
            fill="#ffffff"
            stroke="#090d16"
            strokeWidth="1"
          />
        </svg>

        <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[9px] font-bold text-slate-300">N</span>
        <span className="absolute bottom-0.5 right-1 rounded bg-black/70 px-1 text-[8px] font-semibold text-slate-300">
          MAP
        </span>
      </button>

      {/* GTA V Tri-Bar: Health (Green), Armor (Blue), Special Skill (Amber) */}
      <div
        className="flex gap-1 rounded-lg border border-white/15 p-1"
        style={{ width: size, backgroundColor: 'rgba(10, 14, 24, 0.9)' }}
      >
        <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
          <div
            className="h-full transition-all duration-100"
            style={{ width: `${hud.health}%`, backgroundColor: hud.health > 30 ? '#10b981' : '#ef4444' }}
          />
        </div>
        <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
          <div className="h-full bg-sky-400 transition-all duration-100" style={{ width: `${hud.armor}%` }} />
        </div>
        <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
          <div className="h-full bg-amber-400 transition-all duration-100" style={{ width: `${hud.specialCharge}%` }} />
        </div>
      </div>
    </div>
  );
};
