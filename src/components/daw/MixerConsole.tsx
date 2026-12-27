import { useEffect, useState } from 'react';
import { Download, Layers, Volume2 } from 'lucide-react';
import { InstrumentType, Track } from '../../types/daw';
import { INSTRUMENT_CATEGORIES, INSTRUMENTS_LIST, INSTRUMENTS_META } from '../../audio/notes';
import { audioEngine } from '../../audio/audioEngine';

interface MixerConsoleProps {
  tracks: Track[];
  selectedTrackId: string;
  masterVolume: number;
  isBouncing: boolean;
  isExportingWav: boolean;
  onSelectTrack: (trackId: string) => void;
  onUpdateTrack: (trackId: string, patch: Partial<Track>) => void;
  onMasterVolumeChange: (val: number) => void;
  onBounceToAudioTrack: () => void;
  onExportWav: () => void;
}

export default function MixerConsole({
  tracks,
  selectedTrackId,
  masterVolume,
  isBouncing,
  isExportingWav,
  onSelectTrack,
  onUpdateTrack,
  onMasterVolumeChange,
  onBounceToAudioTrack,
  onExportWav,
}: MixerConsoleProps) {
  const [meterLevel, setMeterLevel] = useState(0);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const level = audioEngine.getMasterLevel();
      setMeterLevel((prev) => (level > prev ? level : Math.max(0, prev * 0.85)));
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const anySolo = tracks.some((t) => t.solo);

  const handleInstrumentChange = (trackId: string, instrument: InstrumentType) => {
    const meta = INSTRUMENTS_META[instrument];
    onUpdateTrack(trackId, {
      instrument,
      color: meta.defaultColor,
      cutoff: meta.defaultCutoff,
      reverb: meta.defaultReverb,
      delay: meta.defaultDelay,
    });
  };

  const formatPan = (pan: number) => {
    if (Math.abs(pan) < 0.04) return 'C';
    return pan < 0 ? `L${Math.round(Math.abs(pan) * 100)}` : `R${Math.round(pan * 100)}`;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0C0F14] overflow-hidden select-none">
      {/* Mixer Top Action Strip */}
      <div className="px-3 sm:px-4 py-2 bg-[#141821] border-b border-[#232833] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-zinc-100">وحدة الميكسر والدمج</span>
          <span className="text-zinc-600">·</span>
          <span className="font-mono text-zinc-400 tabular-nums">{tracks.length} channels</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onBounceToAudioTrack}
            disabled={isBouncing}
            className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>{isBouncing ? 'جارٍ الدمج...' : 'دمج كل الأصوات في مسار صوتي'}</span>
          </button>

          <button
            type="button"
            onClick={onExportWav}
            disabled={isExportingWav}
            className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isExportingWav ? 'جارٍ التصدير...' : 'تصدير WAV'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Scrollable Channel Strips + Master */}
      <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto p-3 flex items-stretch gap-2.5" dir="ltr">
        {tracks.map((track) => {
          const isSelected = track.id === selectedTrackId;
          const isAudible = anySolo ? track.solo : !track.muted;

          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track.id)}
              className={`w-[138px] shrink-0 rounded-xl border flex flex-col justify-between p-2.5 gap-2.5 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#181D27] border-amber-500/50'
                  : 'bg-[#12161E] border-[#222834] hover:border-[#2E3646]'
              }`}
            >
              {/* Channel Top: Name & Instrument */}
              <div className="flex flex-col gap-1.5">
                <div className="h-1 w-full rounded-full" style={{ backgroundColor: track.color, opacity: isAudible ? 1 : 0.35 }} />
                <div className="text-xs font-semibold text-zinc-100 truncate text-right" dir="rtl" title={track.name}>
                  {track.name}
                </div>

                {track.kind === 'instrument' ? (
                  <select
                    value={track.instrument}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => handleInstrumentChange(track.id, e.target.value as InstrumentType)}
                    aria-label={`آلة ${track.name}`}
                    className="h-6 w-full px-1.5 rounded bg-[#0B0E13] border border-[#252B37] text-[10px] text-zinc-300 focus:outline-none focus:border-amber-500/60 cursor-pointer"
                    dir="rtl"
                  >
                    {INSTRUMENT_CATEGORIES.map((cat) => (
                      <optgroup key={cat.id} label={cat.label}>
                        {INSTRUMENTS_LIST.filter((i) => i.category === cat.id).map((item) => (
                          <option key={item.type} value={item.type}>
                            {item.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                ) : (
                  <div className="h-6 px-2 rounded bg-[#0B0E13] border border-[#252B37] flex items-center justify-center text-[10px] font-mono text-cyan-400">
                    AUDIO ({track.audioClips.length})
                  </div>
                )}
              </div>

              {/* Effects & EQ */}
              <div className="flex flex-col gap-1.5 text-[10px] font-mono text-zinc-400" onClick={(e) => e.stopPropagation()}>
                <label className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <span>PAN</span>
                    <span className="text-zinc-200 tabular-nums">{formatPan(track.pan)}</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.02}
                    value={track.pan}
                    onChange={(e) => onUpdateTrack(track.id, { pan: Number(e.target.value) })}
                    className="w-full h-1 accent-sky-400 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <span>CUT</span>
                    <span className="text-zinc-200 tabular-nums">
                      {track.cutoff >= 1000 ? `${(track.cutoff / 1000).toFixed(1)}k` : `${track.cutoff}`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={250}
                    max={18000}
                    step={50}
                    value={track.cutoff}
                    onChange={(e) => onUpdateTrack(track.id, { cutoff: Number(e.target.value) })}
                    className="w-full h-1 accent-amber-400 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <span>REV</span>
                    <span className="text-zinc-200 tabular-nums">{Math.round(track.reverb * 100)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={track.reverb}
                    onChange={(e) => onUpdateTrack(track.id, { reverb: Number(e.target.value) })}
                    className="w-full h-1 accent-violet-400 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <span>DLY</span>
                    <span className="text-zinc-200 tabular-nums">{Math.round(track.delay * 100)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={track.delay}
                    onChange={(e) => onUpdateTrack(track.id, { delay: Number(e.target.value) })}
                    className="w-full h-1 accent-cyan-400 cursor-pointer"
                  />
                </label>
              </div>

              {/* Mute / Solo + Volume Fader */}
              <div className="flex flex-col gap-2 pt-1 border-t border-[#1F2531]" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateTrack(track.id, { muted: !track.muted })}
                    className={`flex-1 h-6 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                      track.muted
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-[#0B0E13] text-zinc-400 hover:text-zinc-100 border border-[#252B37]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateTrack(track.id, { solo: !track.solo })}
                    className={`flex-1 h-6 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                      track.solo
                        ? 'bg-sky-500 text-zinc-950'
                        : 'bg-[#0B0E13] text-zinc-400 hover:text-zinc-100 border border-[#252B37]'
                    }`}
                  >
                    S
                  </button>
                </div>

                {/* Vertical Volume Meter/Fader Container */}
                <div className="flex items-center justify-center gap-2 py-1 bg-[#0B0D12] rounded-lg border border-[#1E2430] h-[112px]">
                  <div className="relative h-[88px] w-7 flex items-center justify-center">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={track.volume}
                      onChange={(e) => onUpdateTrack(track.id, { volume: Number(e.target.value) })}
                      aria-label={`مستوى صوت ${track.name}`}
                      className="w-[84px] -rotate-90 origin-center accent-emerald-400 cursor-pointer"
                    />
                  </div>
                  <div className="flex flex-col justify-between h-[84px] text-[9px] font-mono text-zinc-500 tabular-nums">
                    <span>100</span>
                    <span className="text-zinc-100 font-bold text-[10px]">
                      {Math.round(track.volume * 100)}%
                    </span>
                    <span>0</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Master Channel Strip */}
        <div className="w-[144px] shrink-0 rounded-xl border border-amber-500/40 bg-[#151821] flex flex-col justify-between p-2.5 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <div className="h-1 w-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500" />
            <div className="flex items-center justify-between text-xs font-bold text-amber-400">
              <span>MASTER</span>
              <Volume2 className="w-3.5 h-3.5" />
            </div>
            <div className="text-[10px] text-zinc-400 text-right" dir="rtl">
              الخرج النهائي والضاغط
            </div>
          </div>

          <div className="flex-1 min-h-[112px] flex items-center justify-center gap-3 py-2 bg-[#0A0C10] rounded-lg border border-[#232936]">
            {/* Master Vertical Fader */}
            <div className="relative h-[120px] w-7 flex items-center justify-center">
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={masterVolume}
                onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
                aria-label="صوت الماستر"
                className="w-[112px] -rotate-90 origin-center accent-amber-400 cursor-pointer"
              />
            </div>

            {/* Live Vertical Peak Meter */}
            <div className="w-4 h-[112px] rounded-full bg-[#191E28] border border-[#262C39] overflow-hidden flex flex-col justify-end p-0.5">
              <div
                className={`w-full rounded-full transition-[height] duration-75 ${
                  meterLevel > 0.88
                    ? 'bg-rose-500'
                    : meterLevel > 0.65
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                }`}
                style={{ height: `${Math.max(2, Math.round(meterLevel * 100))}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1 text-center font-mono">
            <span className="text-sm font-bold text-zinc-100 tabular-nums">
              {Math.round(masterVolume * 100)}%
            </span>
            <span className="text-[9px] text-zinc-500">LIMITER · 44.1kHz</span>
          </div>
        </div>
      </div>
    </div>
  );
}
