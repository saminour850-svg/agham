import { CopyPlus, Trash2 } from 'lucide-react';
import { InstrumentType, Track } from '../../types/daw';
import { INSTRUMENT_CATEGORIES, INSTRUMENTS_LIST, INSTRUMENTS_META } from '../../audio/notes';

interface ChannelInspectorProps {
  track: Track | undefined;
  snap: 0.25 | 0.5 | 1;
  onSnapChange: (snap: 0.25 | 0.5 | 1) => void;
  onUpdateTrack: (trackId: string, patch: Partial<Track>) => void;
  onStretchTrackNotes: (trackId: string, factor: 2 | 0.5) => void;
  onDuplicateLastBar: (trackId: string) => void;
  onClearTrackNotes: (trackId: string) => void;
}

export default function ChannelInspector({
  track,
  snap,
  onSnapChange,
  onUpdateTrack,
  onStretchTrackNotes,
  onDuplicateLastBar,
  onClearTrackNotes,
}: ChannelInspectorProps) {
  if (!track) return null;

  const panLabel =
    Math.abs(track.pan) < 0.04
      ? 'C'
      : track.pan < 0
        ? `L${Math.round(Math.abs(track.pan) * 100)}`
        : `R${Math.round(track.pan * 100)}`;

  return (
    <div className="px-3 py-1.5 bg-[#141820] border-b border-[#232833] flex flex-wrap items-center justify-between gap-2.5 shrink-0 select-none">
      {/* Active Channel + Grouped Instrument Switcher (All 13 Eastern & Western Voices) */}
      <div className="flex items-center gap-2.5 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: track.color }}
          />
          <span className="text-xs font-bold text-zinc-100 whitespace-nowrap">
            {track.name}
          </span>
        </div>

        {track.kind === 'instrument' && (
          <select
            value={track.instrument}
            onChange={(e) => {
              const inst = e.target.value as InstrumentType;
              const meta = INSTRUMENTS_META[inst];
              onUpdateTrack(track.id, {
                instrument: inst,
                color: meta.defaultColor,
                cutoff: meta.defaultCutoff,
                reverb: meta.defaultReverb,
                delay: meta.defaultDelay,
              });
            }}
            aria-label="اختيار الآلة الموسيقية"
            className="h-7 px-2 rounded-md bg-[#0B0D12] border border-[#2A3140] text-xs font-medium text-amber-300 focus:outline-none focus:border-amber-500/60 cursor-pointer"
          >
            {INSTRUMENT_CATEGORIES.map((cat) => (
              <optgroup key={cat.id} label={cat.label} className="bg-[#161921] text-amber-400">
                {INSTRUMENTS_LIST.filter((i) => i.category === cat.id).map((item) => (
                  <option key={item.type} value={item.type} className="bg-[#161921] text-zinc-100">
                    {item.label} ({item.englishLabel})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
      </div>

      {/* DSP Sliders */}
      <div className="flex items-center gap-3.5 flex-wrap" dir="ltr">
        <label className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
          <span>VOL</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={track.volume}
            onChange={(e) => onUpdateTrack(track.id, { volume: Number(e.target.value) })}
            className="w-14 h-1 accent-emerald-400 cursor-pointer"
          />
          <span className="w-6 text-zinc-200 tabular-nums">
            {Math.round(track.volume * 100)}
          </span>
        </label>

        <label className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
          <span>PAN</span>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.02}
            value={track.pan}
            onChange={(e) => onUpdateTrack(track.id, { pan: Number(e.target.value) })}
            className="w-12 h-1 accent-sky-400 cursor-pointer"
          />
          <span className="w-7 text-zinc-200 tabular-nums">{panLabel}</span>
        </label>

        <label className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
          <span>CUT</span>
          <input
            type="range"
            min={250}
            max={18000}
            step={50}
            value={track.cutoff}
            onChange={(e) => onUpdateTrack(track.id, { cutoff: Number(e.target.value) })}
            className="w-14 h-1 accent-amber-400 cursor-pointer"
          />
          <span className="w-9 text-zinc-200 tabular-nums">
            {track.cutoff >= 1000 ? `${(track.cutoff / 1000).toFixed(1)}k` : `${track.cutoff}`}
          </span>
        </label>

        <label className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
          <span>REV</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={track.reverb}
            onChange={(e) => onUpdateTrack(track.id, { reverb: Number(e.target.value) })}
            className="w-12 h-1 accent-violet-400 cursor-pointer"
          />
          <span className="w-6 text-zinc-200 tabular-nums">
            {Math.round(track.reverb * 100)}
          </span>
        </label>

        <label className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-400">
          <span>DLY</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={track.delay}
            onChange={(e) => onUpdateTrack(track.id, { delay: Number(e.target.value) })}
            className="w-12 h-1 accent-cyan-400 cursor-pointer"
          />
          <span className="w-6 text-zinc-200 tabular-nums">
            {Math.round(track.delay * 100)}
          </span>
        </label>
      </div>

      {/* Measure Phrase Tools + Snap + Clear */}
      {track.kind === 'instrument' && (
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <div className="inline-flex items-center rounded-md bg-[#0C0F14] border border-[#262B36] overflow-hidden" dir="ltr">
            <button
              type="button"
              onClick={() => onStretchTrackNotes(track.id, 0.5)}
              title="تقصير وضغط النوتات للنصف (÷2)"
              className="h-6 px-2 text-[10px] font-mono font-semibold text-zinc-300 hover:bg-[#1E2430] hover:text-amber-300 cursor-pointer"
            >
              ÷2
            </button>
            <div className="w-px h-4 bg-[#262B36]" />
            <button
              type="button"
              onClick={() => onStretchTrackNotes(track.id, 2)}
              title="مدّ وتوسيع النوتات للضعف (×2)"
              className="h-6 px-2 text-[10px] font-mono font-semibold text-zinc-300 hover:bg-[#1E2430] hover:text-amber-300 cursor-pointer"
            >
              ×2
            </button>
          </div>

          <button
            type="button"
            onClick={() => onDuplicateLastBar(track.id)}
            title="تكرار آخر مازورة وإضافتها بعد نهاية المقطع"
            className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] bg-[#0C0F14] border border-[#262B36] text-zinc-300 hover:text-emerald-300 hover:border-emerald-500/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CopyPlus className="w-3 h-3" />
            <span>نسخ المازورة</span>
          </button>

          <select
            value={snap}
            onChange={(e) => onSnapChange(Number(e.target.value) as 0.25 | 0.5 | 1)}
            aria-label="دقة الشبكة"
            className="h-6 px-1.5 rounded bg-[#0C0F14] border border-[#262B36] text-[11px] font-mono text-zinc-300 focus:outline-none cursor-pointer"
          >
            <option value={0.25}>1/16</option>
            <option value={0.5}>1/8</option>
            <option value={1}>1/4</option>
          </select>

          <button
            type="button"
            onClick={() => onClearTrackNotes(track.id)}
            title="مسح نوتات المسار"
            className="h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>مسح</span>
          </button>
        </div>
      )}
    </div>
  );
}
