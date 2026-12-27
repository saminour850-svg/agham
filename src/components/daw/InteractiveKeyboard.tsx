import { useMemo } from 'react';
import {
  ArrowRightToLine,
  ChevronDown,
  ChevronUp,
  CornerUpLeft,
  Plus,
  Space,
} from 'lucide-react';
import { Track } from '../../types/daw';
import {
  DRUM_ROWS,
  formatBeatsPosition,
  isBlackKey,
  KEYBOARD_NOTE_MAP,
  midiToNoteName,
} from '../../audio/notes';

interface InteractiveKeyboardProps {
  activeTrack: Track | undefined;
  beatsPerBar: number;
  baseOctave: number;
  collapsed: boolean;
  pressedPitches: number[];
  playbackActivePitches: number[];
  isRecordingNotes: boolean;
  stepEntryMode: boolean;
  stepCursorBeat: number;
  stepNoteLength: number;
  onOctaveChange: (octave: number) => void;
  onToggleCollapse: () => void;
  onToggleStepEntry: () => void;
  onStepNoteLengthChange: (len: number) => void;
  onStepBack: () => void;
  onInsertRest: () => void;
  onAppendBar: () => void;
  onNoteOn: (pitch: number) => void;
  onNoteOff: (pitch: number) => void;
}

export default function InteractiveKeyboard({
  activeTrack,
  beatsPerBar,
  baseOctave,
  collapsed,
  pressedPitches,
  playbackActivePitches,
  isRecordingNotes,
  stepEntryMode,
  stepCursorBeat,
  stepNoteLength,
  onOctaveChange,
  onToggleCollapse,
  onToggleStepEntry,
  onStepNoteLengthChange,
  onStepBack,
  onInsertRest,
  onAppendBar,
  onNoteOn,
  onNoteOff,
}: InteractiveKeyboardProps) {
  const baseMidi = (baseOctave + 1) * 12;
  const totalSemitones = 29; // 2.4 octaves

  const highlightedSet = useMemo(
    () => new Set([...pressedPitches, ...playbackActivePitches]),
    [pressedPitches, playbackActivePitches]
  );

  const keyHintByOffset = useMemo(() => {
    const map = new Map<number, string>();
    KEYBOARD_NOTE_MAP.forEach((entry) => map.set(entry.offset, entry.label));
    return map;
  }, []);

  const keys = useMemo(() => {
    const white: Array<{ midi: number; offset: number; hint?: string }> = [];
    const black: Array<{ midi: number; offset: number; whiteIndexAfter: number; hint?: string }> = [];
    let whiteCount = 0;

    for (let offset = 0; offset < totalSemitones; offset++) {
      const midi = baseMidi + offset;
      if (midi > 108) break;
      const hint = keyHintByOffset.get(offset);
      if (isBlackKey(midi)) {
        black.push({ midi, offset, whiteIndexAfter: whiteCount, hint });
      } else {
        white.push({ midi, offset, hint });
        whiteCount++;
      }
    }
    return { white, black };
  }, [baseMidi, keyHintByOffset]);

  const isDrumTrack = activeTrack?.kind === 'instrument' && activeTrack.instrument === 'drums';
  const accentColor = activeTrack?.color || '#F59E0B';

  return (
    <section className="shrink-0 bg-[#101319] border-t border-[#242934] select-none">
      {/* Toolbar */}
      <div className="px-3 py-1.5 bg-[#141821] border-b border-[#202530] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-semibold text-zinc-200 whitespace-nowrap">
            {isDrumTrack ? 'أزرار الطبلة والإيقاعات الحية' : 'لوحة مفاتيح البيانو'}
          </span>

          {!isDrumTrack && (
            <div className="flex items-center gap-1 bg-[#0B0D11] border border-[#252B37] rounded-md px-1 py-0.5 font-mono text-[11px]" dir="ltr">
              <button
                type="button"
                onClick={() => onOctaveChange(Math.max(1, baseOctave - 1))}
                className="w-5 h-5 rounded text-zinc-400 hover:text-white hover:bg-[#1E232E] cursor-pointer"
                aria-label="خفض الأوكتاف"
              >
                -
              </button>
              <span className="px-1 text-amber-400 tabular-nums">C{baseOctave}</span>
              <button
                type="button"
                onClick={() => onOctaveChange(Math.min(5, baseOctave + 1))}
                className="w-5 h-5 rounded text-zinc-400 hover:text-white hover:bg-[#1E232E] cursor-pointer"
                aria-label="رفع الأوكتاف"
              >
                +
              </button>
            </div>
          )}

          {/* Sequential Step-by-Step Entry Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={onToggleStepEntry}
              className={`h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                stepEntryMode
                  ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                  : 'bg-[#0B0D11] border-[#252B37] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ArrowRightToLine className="w-3 h-3" />
              <span>إضافة متتالية</span>
            </button>

            {stepEntryMode && (
              <>
                <span
                  dir="ltr"
                  className="h-6 px-2 rounded bg-[#090C11] border border-cyan-500/35 text-[10px] font-mono text-cyan-300 flex items-center tabular-nums"
                  title="موضع المؤشر الحالي للإضافة"
                >
                  {formatBeatsPosition(stepCursorBeat, beatsPerBar)}
                </span>

                <select
                  value={stepNoteLength}
                  onChange={(e) => onStepNoteLengthChange(Number(e.target.value))}
                  aria-label="طول النوتة المتتالية"
                  className="h-6 px-1.5 rounded bg-[#0B0D11] border border-[#252B37] text-[10px] font-mono text-zinc-200 focus:outline-none cursor-pointer"
                >
                  <option value={0.25}>1/16</option>
                  <option value={0.5}>1/8</option>
                  <option value={1}>1/4</option>
                  <option value={2}>1/2</option>
                  <option value={beatsPerBar}>مازورة</option>
                </select>

                <button
                  type="button"
                  onClick={onStepBack}
                  title="الرجوع خطوة للخلف"
                  className="h-6 px-2 rounded inline-flex items-center gap-1 text-[10px] bg-[#0B0D11] border border-[#252B37] text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <CornerUpLeft className="w-3 h-3" />
                  <span>رجوع</span>
                </button>

                <button
                  type="button"
                  onClick={onInsertRest}
                  title="إدراج فراغ / سكتة والانتقال للخطوة التالية"
                  className="h-6 px-2 rounded inline-flex items-center gap-1 text-[10px] bg-[#0B0D11] border border-[#252B37] text-zinc-300 hover:text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  <Space className="w-3 h-3" />
                  <span>فراغ</span>
                </button>

                <button
                  type="button"
                  onClick={onAppendBar}
                  title="إضافة مازورة جديدة والانتقال إليها"
                  className="h-6 px-2 rounded inline-flex items-center gap-1 text-[10px] bg-[#0B0D11] border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/15 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>مازورة</span>
                </button>
              </>
            )}
          </div>

          {isRecordingNotes && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-400">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span>تسجيل حي نشط</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden lg:inline text-[11px] text-zinc-500">
            {isDrumTrack
              ? 'الطبلة والرقّ: 1–4 · الدرامز الغربية: A–H'
              : 'الكيبورد: Z..M و Q..I للعزف الفوري'}
          </span>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 hover:bg-[#222836] cursor-pointer"
          >
            {collapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>إظهار</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>تصغير</span>
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-2 sm:p-2.5" dir="ltr">
          {isDrumTrack ? (
            <div className="grid grid-cols-5 lg:grid-cols-10 gap-1.5 h-24 sm:h-28">
              {DRUM_ROWS.map((pad) => {
                const active = highlightedSet.has(pad.pitch);
                return (
                  <button
                    key={pad.pitch}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onNoteOn(pad.pitch);
                    }}
                    onPointerUp={() => onNoteOff(pad.pitch)}
                    onPointerLeave={() => onNoteOff(pad.pitch)}
                    style={{
                      borderColor: active ? pad.color : pad.group === 'eastern' ? '#453520' : '#282F3E',
                      backgroundColor: active ? `${pad.color}40` : '#161A23',
                      boxShadow: active ? `0 0 18px ${pad.color}55` : undefined,
                    }}
                    className="rounded-xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.97] px-1"
                  >
                    <span
                      className="text-[11px] sm:text-xs font-bold truncate max-w-full"
                      style={{ color: active ? '#fff' : pad.color }}
                    >
                      {pad.label}
                    </span>
                    <span className="text-[9px] text-zinc-400 truncate max-w-full">
                      {pad.arabicLabel}
                    </span>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#0B0D12] text-zinc-300 border border-[#2A303E]">
                      {pad.keyHint}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="relative h-28 sm:h-32 w-full flex bg-[#090B0E] rounded-lg p-1 border border-[#232833] overflow-hidden">
              {/* White Keys */}
              {keys.white.map((wk) => {
                const active = highlightedSet.has(wk.midi);
                const isC = wk.midi % 12 === 0;
                return (
                  <button
                    key={wk.midi}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onNoteOn(wk.midi);
                    }}
                    onPointerUp={() => onNoteOff(wk.midi)}
                    onPointerLeave={() => {
                      if (pressedPitches.includes(wk.midi)) onNoteOff(wk.midi);
                    }}
                    onPointerCancel={() => onNoteOff(wk.midi)}
                    style={
                      active
                        ? {
                            backgroundColor: accentColor,
                            boxShadow: `0 0 16px ${accentColor}88`,
                          }
                        : undefined
                    }
                    className={`flex-1 h-full border border-[#1E222B] rounded-b-[5px] flex flex-col items-center justify-end pb-1.5 gap-0.5 transition-colors cursor-pointer touch-none ${
                      active
                        ? 'text-zinc-950 font-bold'
                        : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-500'
                    }`}
                  >
                    {wk.hint && (
                      <span
                        className={`text-[10px] font-mono font-bold leading-none ${
                          active ? 'text-zinc-950' : 'text-zinc-700'
                        }`}
                      >
                        {wk.hint}
                      </span>
                    )}
                    <span
                      className={`text-[9px] font-mono leading-none ${
                        active
                          ? 'text-zinc-900'
                          : isC
                            ? 'text-amber-700 font-semibold'
                            : 'text-zinc-400'
                      }`}
                    >
                      {midiToNoteName(wk.midi)}
                    </span>
                  </button>
                );
              })}

              {/* Black Keys Overlay */}
              {keys.black.map((bk) => {
                const active = highlightedSet.has(bk.midi);
                const whiteWidthPct = 100 / keys.white.length;
                const leftPct = bk.whiteIndexAfter * whiteWidthPct - whiteWidthPct * 0.34;
                const widthPct = whiteWidthPct * 0.68;

                return (
                  <button
                    key={bk.midi}
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onNoteOn(bk.midi);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      onNoteOff(bk.midi);
                    }}
                    onPointerLeave={() => {
                      if (pressedPitches.includes(bk.midi)) onNoteOff(bk.midi);
                    }}
                    onPointerCancel={() => onNoteOff(bk.midi)}
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      backgroundColor: active ? accentColor : undefined,
                      boxShadow: active ? `0 0 14px ${accentColor}AA` : undefined,
                    }}
                    className={`absolute top-1 h-[58%] z-10 rounded-b-[4px] border border-black flex flex-col items-center justify-end pb-1.5 cursor-pointer touch-none transition-colors ${
                      active
                        ? 'text-zinc-950 font-bold'
                        : 'bg-[#171B24] hover:bg-[#232937] text-zinc-400'
                    }`}
                  >
                    {bk.hint && (
                      <span className="text-[9px] font-mono leading-none">{bk.hint}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
