import React, { useState } from 'react';
import { CloudRain, Mail, MapPin, Radio, ShieldAlert, Smartphone, Sun, X } from 'lucide-react';
import { MISSIONS } from '../game/story';
import { GraphicsQuality, HudSnapshot, TimeOfDay, WeatherType } from '../game/types';

interface InGamePhoneProps {
  hud: HudSnapshot;
  onClose: () => void;
  onSetWaypoint: (coords: [number, number]) => void;
  onStartMission: (id: string) => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onSetWeather: (w: WeatherType) => void;
  onSetQuality: (q: GraphicsQuality) => void;
  onCycleRadio: () => void;
}

export const InGamePhone: React.FC<InGamePhoneProps> = ({
  hud,
  onClose,
  onSetWaypoint,
  onStartMission,
  onSetTimeOfDay,
  onSetWeather,
  onSetQuality,
  onCycleRadio,
}) => {
  const [tab, setTab] = useState<'messages' | 'jobs' | 'settings'>('jobs');

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-end p-4 sm:p-6"
      style={{ backgroundColor: 'rgba(6, 9, 16, 0.55)' }}
      onClick={onClose}
    >
      <div
        className="flex h-[84vh] max-h-[520px] w-full max-w-[330px] flex-col overflow-hidden rounded-3xl border-2 border-slate-700 bg-slate-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Phone Status Top */}
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-900 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-sky-400" />
            <span className="font-display text-sm font-bold text-white">PalmOS</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Phone Navigation Tabs */}
        <div className="grid grid-cols-3 border-b border-white/10 bg-slate-900/70 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('jobs')}
            className={`py-2.5 ${tab === 'jobs' ? 'border-b-2 border-amber-400 text-amber-300' : 'text-slate-400'}`}
          >
            Jobs & Heist
          </button>
          <button
            type="button"
            onClick={() => setTab('messages')}
            className={`py-2.5 ${tab === 'messages' ? 'border-b-2 border-amber-400 text-amber-300' : 'text-slate-400'}`}
          >
            Messages ({hud.messages.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`py-2.5 ${tab === 'settings' ? 'border-b-2 border-amber-400 text-amber-300' : 'text-slate-400'}`}
          >
            World / GPU
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          {tab === 'jobs' &&
            MISSIONS.map((m) => {
              const done = hud.completedMissions.includes(m.id);
              const active = hud.activeMissionId === m.id;
              return (
                <div key={m.id} className="rounded-xl border border-white/10 bg-slate-900 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-white">{m.title}</span>
                    <span className={`text-[10px] font-bold ${m.isHeist ? 'text-emerald-400' : 'text-amber-400'}`}>
                      +${m.rewardCash.toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{m.summary}</p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSetWaypoint(m.startPos);
                        onClose();
                      }}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-slate-800 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                    >
                      <MapPin className="h-3 w-3 text-fuchsia-400" />
                      <span>GPS Pin</span>
                    </button>
                    <button
                      type="button"
                      disabled={!!hud.activeMissionId}
                      onClick={() => {
                        onStartMission(m.id);
                        onClose();
                      }}
                      className={`flex-1 rounded-lg py-1.5 text-[11px] font-bold ${
                        active
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : hud.activeMissionId
                          ? 'bg-slate-800 text-slate-500'
                          : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                      }`}
                    >
                      {active ? 'Active' : done ? 'Replay' : 'Launch'}
                    </button>
                  </div>
                </div>
              );
            })}

          {tab === 'messages' &&
            hud.messages.map((msg) => (
              <div key={msg.id} className="rounded-xl border border-white/10 bg-slate-900 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-white">
                    <Mail className="h-3.5 w-3.5 text-sky-400" />
                    {msg.sender}
                  </span>
                  <span className="text-[10px] text-slate-500">{msg.time}</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-amber-300">{msg.subject}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{msg.body}</p>
              </div>
            ))}

          {tab === 'settings' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-white/10 bg-slate-900 p-3">
                <div className="mb-2 flex items-center gap-1.5 font-bold text-white">
                  <Sun className="h-3.5 w-3.5 text-amber-400" /> Time of Day
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['sunset', 'midnight', 'daylight'] as const).map((tod) => (
                    <button
                      key={tod}
                      type="button"
                      onClick={() => onSetTimeOfDay(tod)}
                      className={`rounded-lg py-1.5 capitalize font-semibold ${
                        hud.timeOfDay === tod ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {tod}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900 p-3">
                <div className="mb-2 flex items-center gap-1.5 font-bold text-white">
                  <CloudRain className="h-3.5 w-3.5 text-sky-400" /> Weather
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['clear', 'rain', 'storm'] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onSetWeather(w)}
                      className={`rounded-lg py-1.5 capitalize font-semibold ${
                        hud.weather === w ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900 p-3">
                <div className="mb-2 flex items-center gap-1.5 font-bold text-white">
                  <ShieldAlert className="h-3.5 w-3.5 text-emerald-400" /> Graphics Performance
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetQuality('mobile')}
                    className={`rounded-lg py-1.5 font-semibold ${
                      hud.quality === 'mobile' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Mobile 60FPS
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetQuality('high')}
                    className={`rounded-lg py-1.5 font-semibold ${
                      hud.quality === 'high' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    Ultra 4K Bloom
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={onCycleRadio}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-slate-900 p-3 font-semibold text-white hover:bg-slate-800"
              >
                <span className="flex items-center gap-1.5">
                  <Radio className="h-4 w-4 text-pink-400" /> Car Radio
                </span>
                <span className="uppercase text-amber-300">{hud.radioStation}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
