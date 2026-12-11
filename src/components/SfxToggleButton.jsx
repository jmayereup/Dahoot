import { useState, useEffect } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { isSfxMuted, toggleSfxMuted, subscribeSfxMuted, playTap } from '../utils/soundEffects';

export function SfxToggleButton({ className = '' }) {
  const [muted, setMuted] = useState(() => isSfxMuted());

  useEffect(() => {
    return subscribeSfxMuted(setMuted);
  }, []);

  const handleToggle = () => {
    const nextMuted = toggleSfxMuted();
    setMuted(nextMuted);
    if (!nextMuted) {
      playTap();
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={muted ? 'Enable sound effects' : 'Mute sound effects'}
      aria-pressed={!muted}
      title={muted ? 'Enable sound effects' : 'Mute sound effects'}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer select-none ${
        muted
          ? 'bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-200/70'
          : 'bg-white/90 border-rose-200/80 text-slate-700 hover:border-rose-300 hover:bg-rose-50/40 shadow-2xs'
      } ${className}`}
    >
      {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-rose-400" />}
      <span>{muted ? 'SFX Off' : 'SFX On'}</span>
    </button>
  );
}
