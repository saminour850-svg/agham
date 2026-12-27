import { useEffect, useMemo, useRef, useState } from 'react';
import { MidiNote, Track } from '../../types/daw';
import { DRUM_ROWS, isBlackKey, midiToNoteName, RHYTHM_PRESETS } from '../../audio/notes';

interface PianoRollProps {
  track: Track;
  bars: number;
  beatsPerBar: number;
  snap: 0.25 | 0.5 | 1;
  currentBeat: number;
  stepEntryMode: boolean;
  stepCursorBeat: number;
  activePitches: number[];
  onAddNote: (trackId: string, pitch: number, startBeat: number, durationBeats: number) => void;
  onUpdateNote: (trackId: string, noteId: string, patch: Partial<MidiNote>) => void;
  onDeleteNote: (trackId: string, noteId: string) => void;
  onPreviewPitch: (pitch: number) => void;
  onSeekBeat: (beat: number) => void;
  onSetStepCursor: (beat: number) => void;
  onApplyRhythmPreset: (presetId: string) => void;
}

const MIN_PITCH = 36; // C2
const MAX_PITCH = 84; // C6
const ROW_HEIGHT = 20;
const STEP_WIDTH = 28; // px per 16th-note (0.25 beat) -> 1 beat = 112px

interface DragState {
  mode: 'move' | 'resize';
  noteId: string;
  startX: number;
  startY: number;
  origStartBeat: number;
  origDuration: number;
  origPitch: number;
  moved: boolean;
}

export default function PianoRoll({
  track,
  bars,
  beatsPerBar,
  snap,
  currentBeat,
  stepEntryMode,
  stepCursorBeat,
  activePitches,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onPreviewPitch,
  onSeekBeat,
  onSetStepCursor,
  onApplyRhythmPreset,
}: PianoRollProps) {
  const safeBpb = Math.max(1, beatsPerBar || 4);
  const totalBeats = bars * safeBpb;
  const stepsPerBar = safeBpb * 4;
  const totalSteps = totalBeats * 4; // 16th-note steps
  const gridWidth = totalSteps * STEP_WIDTH;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const pitches = useMemo(() => {
    const arr: number[] = [];
    for (let p = MAX_PITCH; p >= MIN_PITCH; p--) arr.push(p);
    return arr;
  }, []);

  const activeSet = useMemo(() => new Set(activePitches), [activePitches]);

  // Center scroll vertically around average note pitch (or C4) when switching tracks
  useEffect(() => {
    if (track.instrument === 'drums') return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const targetPitch =
      track.notes.length > 0
        ? Math.round(track.notes.reduce((sum, n) => sum + n.pitch, 0) / track.notes.length)
        : track.instrument === 'bass'
          ? 43
          : 62;
    const rowIdx = MAX_PITCH - Math.max(MIN_PITCH, Math.min(MAX_PITCH, targetPitch));
    el.scrollTop = Math.max(0, rowIdx * ROW_HEIGHT - el.clientHeight / 2);
  }, [track.id, track.instrument]);

  // Global drag handling for moving / resizing notes smoothly
  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      const movedEnough = Math.abs(dx) > 4 || Math.abs(dy) > 4;

      if (dragState.mode === 'move') {
        const deltaBeats = dx / (STEP_WIDTH * 4);
        const snappedStart = Math.max(
          0,
          Math.min(
            totalBeats - snap,
            Math.round((dragState.origStartBeat + deltaBeats) / snap) * snap
          )
        );
        const deltaRows = Math.round(dy / ROW_HEIGHT);
        const nextPitch = Math.max(
          MIN_PITCH,
          Math.min(MAX_PITCH, dragState.origPitch - deltaRows)
        );
        if (movedEnough && !dragState.moved) {
          setDragState((prev) => (prev ? { ...prev, moved: true } : null));
        }
        onUpdateNote(track.id, dragState.noteId, {
          startBeat: snappedStart,
          pitch: nextPitch,
        });
      } else {
        const deltaBeats = dx / (STEP_WIDTH * 4);
        const nextDur = Math.max(
          snap,
          Math.min(
            totalBeats - dragState.origStartBeat,
            Math.round((dragState.origDuration + deltaBeats) / snap) * snap
          )
        );
        onUpdateNote(track.id, dragState.noteId, { durationBeats: nextDur });
      }
    };

    const onUp = () => {
      if (dragState.mode === 'move' && !dragState.moved) {
        onDeleteNote(track.id, dragState.noteId);
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, totalBeats, snap, track.id, onUpdateNote, onDeleteNote]);

  // DRUM & PERCUSSION STEP SEQUENCER VIEW (10-piece Eastern & Western kit)
  if (track.instrument === 'drums') {
    const activeStep = Math.floor(currentBeat * 4);
    const cursorStep = Math.floor(stepCursorBeat * 4);
    const easternRows = DRUM_ROWS.filter((r) => r.group === 'eastern');
    const westernRows = DRUM_ROWS.filter((r) => r.group === 'western');
    const minSeqWidth = Math.max(820, 160 + totalSteps * 22);

    const renderDrumRow = (row: (typeof DRUM_ROWS)[number]) => {
      const isRowActive = activeSet.has(row.pitch);
      return (
        <div
          key={row.pitch}
          className="flex border-b border-[#1D222D] h-8"
        >
          <button
            type="button"
            onClick={() => onPreviewPitch(row.pitch)}
            className={`w-40 shrink-0 px-2.5 flex items-center justify-between border-r border-[#232833] text-left transition-colors cursor-pointer sticky left-0 z-10 ${
              isRowActive ? 'bg-[#202634]' : 'bg-[#12151C] hover:bg-[#181D27]'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: row.color,
                  boxShadow: isRowActive ? `0 0 8px ${row.color}` : undefined,
                }}
              />
              <span className="text-[11px] font-medium text-zinc-200 truncate">
                {row.arabicLabel}
              </span>
            </div>
            <span className="text-[9px] font-mono text-zinc-400 bg-[#0B0D11] px-1.5 py-0.5 rounded border border-[#242936] shrink-0">
              {row.keyHint}
            </span>
          </button>

          <div className="flex-1 flex">
            {Array.from({ length: totalSteps }).map((_, stepIdx) => {
              const beatPos = stepIdx * 0.25;
              const existing = track.notes.find(
                (n) => n.pitch === row.pitch && Math.abs(n.startBeat - beatPos) < 0.01
              );
              const isBeatGroupEven = Math.floor(stepIdx / 4) % 2 === 0;
              const isCurrent = stepIdx === activeStep;
              const isCursor = stepEntryMode && stepIdx === cursorStep;
              const isBarBorder = (stepIdx + 1) % stepsPerBar === 0;
              const isBeatBorder = (stepIdx + 1) % 4 === 0;

              return (
                <button
                  key={stepIdx}
                  type="button"
                  onClick={() => {
                    if (existing) {
                      onDeleteNote(track.id, existing.id);
                    } else {
                      onPreviewPitch(row.pitch);
                      onAddNote(track.id, row.pitch, beatPos, 0.25);
                    }
                    if (stepEntryMode) onSetStepCursor(beatPos);
                  }}
                  aria-label={`${row.arabicLabel} step ${stepIdx + 1}`}
                  className={`flex-1 relative p-[2px] cursor-pointer transition-colors border-r ${
                    isBarBorder
                      ? 'border-[#394256]'
                      : isBeatBorder
                        ? 'border-[#252B37]'
                        : 'border-[#181C25]'
                  } ${
                    isCursor
                      ? 'bg-cyan-500/20'
                      : isCurrent
                        ? 'bg-amber-500/15'
                        : isBeatGroupEven
                          ? 'bg-[#12161E]'
                          : 'bg-[#0F131A]'
                  }`}
                >
                  <span
                    className="block w-full h-full rounded-[3px] transition-all"
                    style={
                      existing
                        ? {
                            backgroundColor: row.color,
                            opacity: 0.55 + existing.velocity * 0.45,
                            boxShadow: isCurrent ? `0 0 8px ${row.color}` : undefined,
                          }
                        : {
                            backgroundColor: 'rgba(255,255,255,0.035)',
                          }
                    }
                  />
                </button>
              );
            })}
          </div>
        </div>
      );
    };

    return (
      <div className="flex-1 min-h-0 flex flex-col bg-[#0D1015] overflow-hidden select-none">
        {/* Rhythm Presets Toolbar */}
        <div className="px-3 py-1.5 bg-[#131720] border-b border-[#222834] flex items-center gap-2 overflow-x-auto shrink-0">
          <span className="text-[11px] font-semibold text-zinc-400 whitespace-nowrap shrink-0">
            إيقاعات جاهزة:
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {RHYTHM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyRhythmPreset(preset.id)}
                className="h-6 px-2.5 rounded-md bg-[#0C0F14] hover:bg-amber-500/20 border border-[#262D3B] hover:border-amber-500/50 text-[11px] font-medium text-zinc-200 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Step Sequencer Grid */}
        <div className="flex-1 min-h-0 overflow-auto p-2.5" dir="ltr">
          <div
            className="rounded-xl border border-[#232833] bg-[#12151C] overflow-hidden"
            style={{ minWidth: minSeqWidth }}
          >
            {/* Ruler */}
            <div className="flex border-b border-[#232833] bg-[#0F1218] h-7 sticky top-0 z-20">
              <div className="w-40 shrink-0 px-2.5 flex items-center text-[10px] font-mono text-zinc-500 border-r border-[#232833] sticky left-0 bg-[#0F1218] z-30">
                PERCUSSION ({bars}×{safeBpb})
              </div>
              <div className="flex-1 flex">
                {Array.from({ length: totalSteps }).map((_, stepIdx) => {
                  const isBarStart = stepIdx % stepsPerBar === 0;
                  const isBeatStart = stepIdx % 4 === 0;
                  const isCurrent = stepIdx === activeStep;
                  const isCursor = stepEntryMode && stepIdx === cursorStep;
                  const barNum = Math.floor(stepIdx / stepsPerBar) + 1;
                  const beatInBar = Math.floor((stepIdx % stepsPerBar) / 4) + 1;

                  return (
                    <button
                      key={stepIdx}
                      type="button"
                      onClick={() => {
                        const b = stepIdx * 0.25;
                        onSeekBeat(b);
                        if (stepEntryMode) onSetStepCursor(b);
                      }}
                      className={`flex-1 flex items-center justify-center text-[9px] font-mono tabular-nums cursor-pointer border-r ${
                        isBarStart
                          ? 'border-[#394256]'
                          : isBeatStart
                            ? 'border-[#252B37]'
                            : 'border-[#1B2029]'
                      } ${
                        isCursor
                          ? 'bg-cyan-500/30 text-cyan-200 font-bold'
                          : isCurrent
                            ? 'bg-amber-500/30 text-amber-300 font-bold'
                            : isBeatStart
                              ? 'text-zinc-300 hover:bg-[#1C212C]'
                              : 'text-zinc-600 hover:bg-[#181C26]'
                      }`}
                    >
                      {isBarStart ? `${barNum}` : isBeatStart ? `.${beatInBar}` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eastern Percussion Group */}
            <div className="px-2.5 py-0.5 bg-[#171B24] border-b border-[#232833] text-[9px] font-mono tracking-wider text-amber-400/90 sticky left-0">
              EASTERN / ARABIC TABLA & RIQ (KEYS 1–4)
            </div>
            {easternRows.map(renderDrumRow)}

            {/* Western Drum Kit Group */}
            <div className="px-2.5 py-0.5 bg-[#171B24] border-y border-[#232833] text-[9px] font-mono tracking-wider text-sky-400/90 sticky left-0">
              WESTERN DRUM KIT (KEYS A–H)
            </div>
            {westernRows.map(renderDrumRow)}
          </div>
        </div>
      </div>
    );
  }

  // MELODIC PIANO ROLL VIEW
  const playheadX = (currentBeat / totalBeats) * gridWidth;
  const stepCursorX = (Math.min(totalBeats, Math.max(0, stepCursorBeat)) / totalBeats) * gridWidth;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0C0F14] select-none" dir="ltr">
      <div ref={scrollContainerRef} className="flex-1 overflow-auto relative">
        <div className="flex" style={{ width: 64 + gridWidth }}>
          {/* Sticky Left Piano Key Labels */}
          <div className="sticky left-0 z-20 w-16 shrink-0 bg-[#13171F] border-r border-[#262C39]">
            <div className="sticky top-0 z-30 h-6 bg-[#0F1218] border-b border-[#262C39] flex items-center justify-center text-[9px] font-mono text-zinc-500">
              NOTE
            </div>
            {pitches.map((pitch) => {
              const black = isBlackKey(pitch);
              const isC = pitch % 12 === 0;
              const active = activeSet.has(pitch);
              return (
                <button
                  key={pitch}
                  type="button"
                  onClick={() => onPreviewPitch(pitch)}
                  style={{ height: ROW_HEIGHT }}
                  className={`w-full px-1.5 flex items-center justify-end text-[10px] font-mono tabular-nums border-b border-[#1D222D] cursor-pointer transition-colors ${
                    active
                      ? 'bg-amber-400 text-zinc-950 font-bold'
                      : black
                        ? 'bg-[#171B24] text-zinc-400 hover:bg-[#232938]'
                        : isC
                          ? 'bg-[#262D3B] text-zinc-100 font-semibold hover:bg-[#313A4B]'
                          : 'bg-[#1E232E] text-zinc-300 hover:bg-[#29303F]'
                  }`}
                >
                  {isC || active ? midiToNoteName(pitch) : midiToNoteName(pitch).replace(/\d/, '')}
                </button>
              );
            })}
          </div>

          {/* Grid Area */}
          <div className="relative" style={{ width: gridWidth }}>
            {/* Sticky Ruler */}
            <div
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                const beat = Math.round(((x / rect.width) * totalBeats) / snap) * snap;
                onSeekBeat(beat);
                if (stepEntryMode) onSetStepCursor(beat);
              }}
              className="sticky top-0 z-10 h-6 bg-[#0F1218] border-b border-[#262C39] flex cursor-pointer"
            >
              {Array.from({ length: totalBeats }).map((_, beatIdx) => {
                const isBarStart = beatIdx % safeBpb === 0;
                const barNum = Math.floor(beatIdx / safeBpb) + 1;
                const beatInBar = (beatIdx % safeBpb) + 1;
                return (
                  <div
                    key={beatIdx}
                    style={{ width: STEP_WIDTH * 4 }}
                    className={`h-full shrink-0 border-r px-1.5 flex items-center text-[10px] font-mono tabular-nums ${
                      isBarStart
                        ? 'border-[#3A4357] text-zinc-100 font-semibold'
                        : 'border-[#202633] text-zinc-500'
                    }`}
                  >
                    {isBarStart ? `${barNum}` : `${barNum}.${beatInBar}`}
                  </div>
                );
              })}
            </div>

            {/* Horizontal Pitch Rows + Vertical Step Lines */}
            <div
              className="relative"
              style={{ height: pitches.length * ROW_HEIGHT }}
              onClick={(e) => {
                if ((e.target as HTMLElement).dataset.role === 'note') return;
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                const y = Math.max(0, Math.min(rect.height - 1, e.clientY - rect.top));
                const rowIdx = Math.floor(y / ROW_HEIGHT);
                const pitch = pitches[rowIdx];
                const rawBeat = x / (STEP_WIDTH * 4);
                const snappedBeat = Math.max(
                  0,
                  Math.min(totalBeats - snap, Math.floor(rawBeat / snap) * snap)
                );
                onPreviewPitch(pitch);
                onAddNote(track.id, pitch, snappedBeat, Math.max(snap, 0.5));
                if (stepEntryMode) onSetStepCursor(snappedBeat);
              }}
            >
              {pitches.map((pitch) => {
                const black = isBlackKey(pitch);
                const isC = pitch % 12 === 0;
                return (
                  <div
                    key={pitch}
                    style={{ height: ROW_HEIGHT }}
                    className={`w-full border-b ${
                      isC ? 'border-[#2D3445]' : 'border-[#181D26]'
                    } ${black ? 'bg-[#0E1117]' : 'bg-[#12161E]'}`}
                  />
                );
              })}

              {/* Vertical Grid Lines */}
              <div className="absolute inset-0 flex pointer-events-none">
                {Array.from({ length: totalSteps }).map((_, stepIdx) => {
                  const isBar = (stepIdx + 1) % stepsPerBar === 0;
                  const isBeat = (stepIdx + 1) % 4 === 0;
                  return (
                    <div
                      key={stepIdx}
                      style={{ width: STEP_WIDTH }}
                      className={`h-full shrink-0 border-r ${
                        isBar
                          ? 'border-[#3A4357]'
                          : isBeat
                            ? 'border-[#222836]'
                            : 'border-[#181D27]/70'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Notes */}
              {track.notes.map((n) => {
                const rowIdx = MAX_PITCH - n.pitch;
                if (rowIdx < 0 || rowIdx >= pitches.length) return null;
                if (n.startBeat >= totalBeats) return null;
                const left = n.startBeat * STEP_WIDTH * 4;
                const width = Math.max(12, n.durationBeats * STEP_WIDTH * 4 - 2);
                const top = rowIdx * ROW_HEIGHT + 2;
                const height = ROW_HEIGHT - 4;
                const isSounding =
                  activeSet.has(n.pitch) &&
                  currentBeat >= n.startBeat - 0.05 &&
                  currentBeat <= n.startBeat + n.durationBeats;

                return (
                  <div
                    key={n.id}
                    data-role="note"
                    onClick={(e) => e.stopPropagation()}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onDeleteNote(track.id, n.id);
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const isResizeHandle = (e.target as HTMLElement).dataset.role === 'resize';
                      setDragState({
                        mode: isResizeHandle ? 'resize' : 'move',
                        noteId: n.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origStartBeat: n.startBeat,
                        origDuration: n.durationBeats,
                        origPitch: n.pitch,
                        moved: false,
                      });
                    }}
                    style={{
                      left,
                      top,
                      width,
                      height,
                      backgroundColor: track.color,
                      boxShadow: isSounding ? `0 0 12px ${track.color}` : undefined,
                      opacity: isSounding ? 1 : 0.88,
                    }}
                    title={`${midiToNoteName(n.pitch)} · اضغط للحذف أو اسحب للنقل`}
                    className="absolute rounded-[4px] border border-white/25 flex items-center justify-between px-1.5 cursor-grab active:cursor-grabbing overflow-hidden"
                  >
                    <span className="text-[9px] font-mono font-bold text-zinc-950 truncate pointer-events-none">
                      {width > 30 ? midiToNoteName(n.pitch) : ''}
                    </span>
                    <span
                      data-role="resize"
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-black/25"
                      title="اسحب لتغيير الطول"
                    />
                  </div>
                );
              })}

              {/* Sequential Step Entry Cursor */}
              {stepEntryMode && (
                <div
                  className="absolute top-0 bottom-0 w-[2px] border-l-2 border-dashed border-cyan-400 pointer-events-none z-10"
                  style={{
                    left: stepCursorX,
                    boxShadow: '0 0 10px rgba(34,211,238,0.65)',
                  }}
                />
              )}

              {/* Playhead */}
              <div
                className="absolute top-0 bottom-0 w-[2px] bg-amber-400 pointer-events-none z-10"
                style={{ left: playheadX }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
