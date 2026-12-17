import React from 'react';
import { X } from 'lucide-react';
import { WEAPONS } from '../game/story';
import { WeaponId, WeaponSlotState } from '../game/types';

interface WeaponWheelProps {
  activeWeapon: WeaponId;
  weapons: WeaponSlotState[];
  onSelect: (id: WeaponId) => void;
  onClose: () => void;
}

export const WeaponWheel: React.FC<WeaponWheelProps> = ({
  activeWeapon,
  weapons,
  onSelect,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 16, 0.82)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-xl font-bold tracking-wide text-white">
              WEAPON WHEEL
            </h3>
            <p className="text-xs text-slate-400">
              Select a weapon to equip · Buy more hardware at Ammu-Zone
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-slate-800 p-2 text-slate-200 hover:bg-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {weapons.map((slot) => {
            const spec = WEAPONS[slot.id];
            const isSelected = activeWeapon === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                disabled={!slot.owned}
                onClick={() => {
                  onSelect(slot.id);
                  onClose();
                }}
                className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors ${
                  !slot.owned
                    ? 'cursor-not-allowed border-white/5 bg-slate-950/60 opacity-45'
                    : isSelected
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-white/15 bg-slate-950 hover:border-white/30'
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-display text-sm font-bold text-white">
                    {spec.name}
                  </span>
                  {isSelected && (
                    <span className="text-[10px] font-bold uppercase text-amber-400">Equipped</span>
                  )}
                </div>

                <div className="mt-2 w-full text-xs text-slate-400 tabular-nums">
                  {!slot.owned ? (
                    <span>Locked (${spec.price.toLocaleString()})</span>
                  ) : spec.magSize > 0 ? (
                    <span>
                      Ammo {slot.ammoInMag}/{slot.reserveAmmo}
                    </span>
                  ) : slot.id === 'grenade' ? (
                    <span>Count {slot.reserveAmmo}</span>
                  ) : (
                    <span>Melee</span>
                  )}
                </div>

                <div className="mt-2 h-1 w-full overflow-hidden rounded bg-slate-800">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.min(100, (spec.damage / 150) * 100)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
