import React from 'react';
import { MapPin, Navigation, X } from 'lucide-react';
import { MISSIONS } from '../game/story';
import { HudSnapshot } from '../game/types';
import { ROAD_COORDS, SHOP_MARKERS } from '../game/world';

interface FullMapModalProps {
  hud: HudSnapshot;
  onSetWaypoint: (coords: [number, number] | null) => void;
  onClose: () => void;
}

export const FullMapModal: React.FC<FullMapModalProps> = ({
  hud,
  onSetWaypoint,
  onClose,
}) => {
  const mapPx = 420;
  const worldMin = -320;
  const worldMax = 250;
  const span = worldMax - worldMin;

  const toMap = (wx: number, wz: number) => ({
    x: ((wx - worldMin) / span) * mapPx,
    y: ((wz - worldMin) / span) * mapPx,
  });

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = Math.round(worldMin + nx * span);
    const wz = Math.round(worldMin + ny * span);
    onSetWaypoint([wx, wz]);
  };

  const playerPt = toMap(hud.playerX, hud.playerZ);
  const wpPt = hud.waypoint ? toMap(hud.waypoint[0], hud.waypoint[1]) : null;
  const oceanWidth = ((-220 - worldMin) / span) * mapPx;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 16, 0.86)' }}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl sm:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Map SVG Canvas */}
        <div className="flex flex-1 items-center justify-center bg-slate-950 p-4">
          <svg
            viewBox={`0 0 ${mapPx} ${mapPx}`}
            onClick={handleSvgClick}
            className="aspect-square w-full max-w-[400px] cursor-crosshair rounded-xl border border-white/15 bg-slate-900"
          >
            {/* Ocean */}
            <rect x="0" y="0" width={oceanWidth} height={mapPx} fill="#0c4a6e" />

            {/* Roads */}
            {ROAD_COORDS.map((c) => {
              const vA = toMap(c, -220);
              const vB = toMap(c, 220);
              const hA = toMap(-220, c);
              const hB = toMap(220, c);
              return (
                <g key={c}>
                  <line x1={vA.x} y1={vA.y} x2={vB.x} y2={vB.y} stroke="#475569" strokeWidth="6" />
                  <line x1={hA.x} y1={hA.y} x2={hB.x} y2={hB.y} stroke="#475569" strokeWidth="6" />
                </g>
              );
            })}

            {/* GPS Route Line */}
            {wpPt && (
              <line
                x1={playerPt.x}
                y1={playerPt.y}
                x2={wpPt.x}
                y2={wpPt.y}
                stroke="#d946ef"
                strokeWidth="3"
                strokeDasharray="6 4"
              />
            )}

            {/* Shops */}
            {SHOP_MARKERS.map((s) => {
              const p = toMap(s.x, s.z);
              return (
                <g key={s.id}>
                  <rect x={p.x - 5} y={p.y - 5} width="10" height="10" rx="2" fill={s.color} stroke="#fff" strokeWidth="1" />
                </g>
              );
            })}

            {/* Missions & Heist */}
            {MISSIONS.map((m) => {
              const p = toMap(m.startPos[0], m.startPos[1]);
              return (
                <g key={m.id}>
                  <circle cx={p.x} cy={p.y} r="8" fill={m.isHeist ? '#10b981' : '#f59e0b'} stroke="#0f172a" strokeWidth="1.5" />
                  <text x={p.x} y={p.y + 3.5} fontSize="10" fontWeight="bold" fill="#0f172a" textAnchor="middle">
                    {m.isHeist ? 'H' : 'M'}
                  </text>
                </g>
              );
            })}

            {/* Waypoint Pin */}
            {wpPt && (
              <circle cx={wpPt.x} cy={wpPt.y} r="7" fill="#d946ef" stroke="#fff" strokeWidth="2" />
            )}

            {/* Player Marker */}
            <circle cx={playerPt.x} cy={playerPt.y} r="6.5" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
          </svg>
        </div>

        {/* Legend & Quick GPS Destinations */}
        <div className="flex w-full flex-col justify-between border-t border-white/10 p-4 sm:w-72 sm:border-t-0 sm:border-l">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">PALM COAST GPS</h3>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/15 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Tap anywhere on the map to drop a GPS Waypoint Pin.
            </p>

            <div className="mt-4 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Quick GPS Destinations
              </div>
              {MISSIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSetWaypoint(m.startPos)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-left text-xs hover:border-amber-400/50"
                >
                  <span className="font-semibold text-white">{m.title}</span>
                  <span className={m.isHeist ? 'text-emerald-400' : 'text-amber-400'}>
                    {m.isHeist ? 'HEIST' : 'STORY'}
                  </span>
                </button>
              ))}
              {SHOP_MARKERS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSetWaypoint([s.x, s.z])}
                  className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-left text-xs hover:border-sky-400/50"
                >
                  <span className="text-slate-200">{s.name}</span>
                  <Navigation className="h-3 w-3 text-slate-400" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => onSetWaypoint([-255, 108])}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-left text-xs hover:border-sky-400/50"
              >
                <span className="text-sky-300">Ocean Marina Speedboat</span>
                <MapPin className="h-3 w-3 text-sky-400" />
              </button>
              <button
                type="button"
                onClick={() => onSetWaypoint([-80, 0])}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-left text-xs hover:border-amber-400/50"
              >
                <span className="text-amber-300">Midtown Helipad</span>
                <MapPin className="h-3 w-3 text-amber-400" />
              </button>
            </div>
          </div>

          {hud.waypoint && (
            <button
              type="button"
              onClick={() => onSetWaypoint(null)}
              className="mt-4 w-full rounded-lg border border-fuchsia-500/40 bg-fuchsia-500/15 py-2 text-xs font-bold text-fuchsia-300 hover:bg-fuchsia-500/25"
            >
              Clear GPS Pin
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
