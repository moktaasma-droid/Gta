import React from 'react';
import { Shield, Wrench, X } from 'lucide-react';
import { WEAPONS } from '../game/story';
import { HudSnapshot, ShopType, WeaponId } from '../game/types';

interface ShopModalProps {
  shopType: ShopType;
  hud: HudSnapshot;
  onClose: () => void;
  onBuyWeaponOrAmmo: (id: WeaponId) => void;
  onBuyArmor: () => void;
  onRepairRespray: (hex: string) => void;
  onUpgradeEngine: () => void;
  onSetOutfit: (jacket: string, pants: string) => void;
  onRestSafehouse: () => void;
}

const GARAGE_PAINTS = [
  { name: 'Solaris Orange', hex: '#f97316' },
  { name: 'Miami Cyan', hex: '#06b6d4' },
  { name: 'Crimson Rosso', hex: '#dc2626' },
  { name: 'Emerald Metallic', hex: '#10b981' },
  { name: 'Pearl White', hex: '#f1f5f9' },
  { name: 'Obsidian Matte', hex: '#1e293b' },
];

const OUTFITS = [
  { name: 'Ocean Drive Teal', jacket: '#0f766e', pants: '#1e293b' },
  { name: 'Mastermind Charcoal', jacket: '#27272a', pants: '#18181b' },
  { name: 'Redline Crimson', jacket: '#7f1d1d', pants: '#1c1917' },
  { name: 'Vice Ivory Suit', jacket: '#e2e8f0', pants: '#334155' },
  { name: 'Midnight Bomber', jacket: '#1e1b4b', pants: '#0f172a' },
];

export const ShopModal: React.FC<ShopModalProps> = ({
  shopType,
  hud,
  onClose,
  onBuyWeaponOrAmmo,
  onBuyArmor,
  onRepairRespray,
  onUpgradeEngine,
  onSetOutfit,
  onRestSafehouse,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 16, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              {shopType === 'weapons' && 'AMMU-ZONE ARMORY'}
              {shopType === 'garage' && 'SOLARIS CUSTOMS & RESPRAY'}
              {shopType === 'clothes' && 'OCEAN DRIVE OUTFITTERS'}
              {shopType === 'safehouse' && 'PALM HEIGHTS SAFEHOUSE'}
            </h3>
            <p className="text-xs text-emerald-400 tabular-nums">
              Available Cash: ${hud.cash.toLocaleString()}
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

        {shopType === 'weapons' && (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={onBuyArmor}
              disabled={hud.cash < 500 || hud.armor >= 100}
              className="flex w-full items-center justify-between rounded-xl border border-sky-500/35 bg-sky-500/10 p-3.5 text-left hover:bg-sky-500/20 disabled:opacity-50"
            >
              <div className="flex items-center gap-3">
                <Shield className="h-5 w-5 text-sky-400" />
                <div>
                  <div className="font-display text-sm font-bold text-white">Heavy Tactical Armor</div>
                  <div className="text-xs text-slate-400">Refills Body Armor to 100%</div>
                </div>
              </div>
              <span className="font-display text-sm font-bold text-sky-300">$500</span>
            </button>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {hud.weapons
                .filter((w) => w.id !== 'fists')
                .map((slot) => {
                  const spec = WEAPONS[slot.id];
                  const cost = slot.owned ? spec.ammoPrice : spec.price;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={hud.cash < cost}
                      onClick={() => onBuyWeaponOrAmmo(slot.id)}
                      className="flex items-center justify-between rounded-xl border border-white/15 bg-slate-950 p-3 text-left hover:border-amber-400/50 disabled:opacity-45"
                    >
                      <div>
                        <div className="font-display text-sm font-bold text-white">{spec.name}</div>
                        <div className="text-xs text-slate-400">
                          {slot.owned ? `Buy Ammo (+${spec.magSize * 3})` : `Unlock Weapon · DMG ${spec.damage}`}
                        </div>
                      </div>
                      <span className="font-display text-sm font-bold text-amber-400">
                        ${cost.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {shopType === 'garage' && (
          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-2 text-xs font-semibold text-slate-300">
                Repair & Respray ($350 — Also wipes Wanted Stars!)
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {GARAGE_PAINTS.map((p) => (
                  <button
                    key={p.hex}
                    type="button"
                    disabled={hud.cash < 350}
                    onClick={() => onRepairRespray(p.hex)}
                    className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-slate-950 p-2.5 text-left text-xs font-medium text-white hover:border-cyan-400 disabled:opacity-45"
                  >
                    <span className="h-5 w-5 rounded-full border border-white/30" style={{ backgroundColor: p.hex }} />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={hud.cash < 1200}
              onClick={onUpgradeEngine}
              className="flex w-full items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-left hover:bg-amber-500/20 disabled:opacity-45"
            >
              <div className="flex items-center gap-3">
                <Wrench className="h-5 w-5 text-amber-400" />
                <div>
                  <div className="font-display text-sm font-bold text-white">
                    Twin-Turbo & ECU Tune
                  </div>
                  <div className="text-xs text-slate-400">
                    Increases top speed & acceleration across vehicles
                  </div>
                </div>
              </div>
              <span className="font-display text-sm font-bold text-amber-300">$1,200</span>
            </button>
          </div>
        )}

        {shopType === 'clothes' && (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {OUTFITS.map((o) => (
              <button
                key={o.name}
                type="button"
                onClick={() => {
                  onSetOutfit(o.jacket, o.pants);
                  onClose();
                }}
                className="flex items-center gap-3 rounded-xl border border-white/15 bg-slate-950 p-3 text-left hover:border-purple-400"
              >
                <span className="h-7 w-7 rounded-lg border border-white/25" style={{ backgroundColor: o.jacket }} />
                <div>
                  <div className="font-display text-sm font-bold text-white">{o.name}</div>
                  <div className="text-xs text-slate-400">Equip Street Outfit (Free)</div>
                </div>
              </button>
            ))}
          </div>
        )}

        {shopType === 'safehouse' && (
          <div className="mt-4 space-y-3">
            <p className="text-xs text-slate-300">
              Rest at the Palm Heights Safehouse to restore 100% health, clear police attention, and save your progress.
            </p>
            <button
              type="button"
              onClick={() => {
                onRestSafehouse();
                onClose();
              }}
              className="font-display w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold tracking-wider text-slate-950 hover:bg-emerald-400"
            >
              REST, HEAL & SAVE GAME
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
