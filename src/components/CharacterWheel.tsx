import React from 'react';
import { X } from 'lucide-react';
import { CHARACTERS } from '../game/story';
import { CharacterId } from '../game/types';

interface CharacterWheelProps {
  activeChar: CharacterId;
  onSwitch: (id: CharacterId) => void;
  onClose: () => void;
}

export const CharacterWheel: React.FC<CharacterWheelProps> = ({
  activeChar,
  onSwitch,
  onClose,
}) => {
  const list = Object.values(CHARACTERS);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 9, 16, 0.84)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-xl font-bold tracking-wide text-white">
              SWITCH PROTAGONIST
            </h3>
            <p className="text-xs text-slate-400">
              Each crew member has their own city location, outfit, and Special Skill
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

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {list.map((char) => {
            const isCurrent = char.id === activeChar;
            return (
              <button
                key={char.id}
                type="button"
                onClick={() => {
                  onSwitch(char.id);
                  onClose();
                }}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                  isCurrent
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-white/15 bg-slate-950 hover:border-white/35'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: char.accentColor }}
                    />
                    {isCurrent && (
                      <span className="text-[10px] font-bold uppercase text-amber-400">Active</span>
                    )}
                  </div>
                  <div className="mt-2 font-display text-lg font-bold text-white">{char.name}</div>
                  <div className="text-xs font-medium text-amber-300">{char.role}</div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{char.bio}</p>
                </div>

                <div className="mt-3 rounded-lg border border-white/10 bg-slate-900 p-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    Special: {char.skillName}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">{char.skillDesc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
