import React from 'react';
import { HudSnapshot } from '../game/types';
import { ROAD_COORDS } from '../game/world';

interface MinimapRadarProps {
  hud: HudSnapshot;
}

export const MinimapRadar: React.FC<MinimapRadarProps> = ({ hud }) => {
  const size = 148;
  const center = size / 2;
  const scale = 0.34; // world meters to radar pixels

  // Rotate world coordinates into player-relative radar coordinates
  const cos = Math.cos(hud.playerHeading);
  const sin = Math.sin(hud.playerHeading);

  const toRadar = (wx: number, wz: number) => {
    const dx = wx - hud.playerX;
    const dz = wz - hud.playerZ;
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    return {
      x: center + rx * scale,
      y: center + rz * scale,
    };
  };

  // Ocean polygon point helper
  const oceanNW = toRadar(-900, -900);
  const oceanNE = toRadar(-220, -900);
  const oceanSE = toRadar(-220, 900);
  const oceanSW = toRadar(-900, 900);
  const oceanPoints = `${oceanNW.x},${oceanNW.y} ${oceanNE.x},${oceanNE.y} ${oceanSE.x},${oceanSE.y} ${oceanSW.x},${oceanSW.y}`;

  return (
    <div className="pointer-events-none flex flex-col gap-1.5">
      <div
        className="relative overflow-hidden rounded-xl border border-white/15 shadow-2xl"
        style={{
          width: size,
          height: size,
          backgroundColor: 'rgba(11, 15, 25, 0.88)',
        }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
          {/* Coastal Ocean */}
          <polygon points={oceanPoints} fill="#0c4a6e" opacity="0.85" />

          {/* Road Grid Lines */}
          {ROAD_COORDS.map((coord) => {
            const vA = toRadar(coord, -240);
            const vB = toRadar(coord, 240);
            const hA = toRadar(-240, coord);
            const hB = toRadar(240, coord);
            return (
              <g key={coord}>
                <line x1={vA.x} y1={vA.y} x2={vB.x} y2={vB.y} stroke="#475569" strokeWidth="6" strokeLinecap="round" />
                <line x1={hA.x} y1={hA.y} x2={hB.x} y2={hB.y} stroke="#475569" strokeWidth="6" strokeLinecap="round" />
              </g>
            );
          })}

          {/* Blips (Cash, Parked Cars, Police, Active Race Gate) */}
          {hud.blips.map((blip, idx) => {
            const pos = toRadar(blip.x, blip.z);
            // Clamp blips onto edge ring if outside radar
            const dx = pos.x - center;
            const dy = pos.y - center;
            const dist = Math.hypot(dx, dy);
            const maxR = center - 8;
            const bx = dist > maxR ? center + (dx / dist) * maxR : pos.x;
            const by = dist > maxR ? center + (dy / dist) * maxR : pos.y;

            if (blip.type === 'checkpoint') {
              return (
                <g key={`cp-${idx}`}>
                  <circle cx={bx} cy={by} r="5.5" fill="none" stroke="#22d3ee" strokeWidth="2" />
                  <circle cx={bx} cy={by} r="2.2" fill="#22d3ee" />
                </g>
              );
            }
            if (blip.type === 'police') {
              return (
                <circle
                  key={`cop-${idx}`}
                  cx={bx}
                  cy={by}
                  r={hud.policeAlert ? 4 : 3}
                  fill={hud.policeAlert ? '#ef4444' : '#3b82f6'}
                  stroke="#ffffff"
                  strokeWidth="1"
                />
              );
            }
            if (blip.type === 'cash') {
              return <rect key={`cash-${idx}`} x={bx - 2.5} y={by - 2.5} width="5" height="5" fill="#10b981" />;
            }
            if (blip.type === 'supercar') {
              return <circle key={`sc-${idx}`} cx={bx} cy={by} r="2.8" fill="#f59e0b" />;
            }
            return null;
          })}

          {/* Player Arrow Fixed Center */}
          <polygon
            points={`${center},${center - 7} ${center - 5},${center + 5} ${center},${center + 2.5} ${center + 5},${center + 5}`}
            fill="#ffffff"
            stroke="#090d16"
            strokeWidth="1"
          />
        </svg>

        {/* North Compass Marker */}
        <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[10px] font-bold tracking-wider text-slate-300">
          N
        </span>
      </div>

      {/* GTA Health & Nitro Compact Bars */}
      <div
        className="flex gap-1.5 rounded-lg border border-white/10 p-1.5"
        style={{ width: size, backgroundColor: 'rgba(11, 15, 25, 0.88)' }}
      >
        <div className="flex-1">
          <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${hud.health}%`,
                backgroundColor: hud.health > 35 ? '#10b981' : '#ef4444',
              }}
            />
          </div>
        </div>
        <div className="flex-1">
          <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
            <div
              className="h-full bg-sky-400 transition-all duration-100"
              style={{ width: `${hud.nitro}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
