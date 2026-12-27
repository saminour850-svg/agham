import { useRef } from 'react';
import {
  FileAudio,
  Layers,
  Mic,
  Plus,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { AudioClip, InstrumentType, Track } from '../../types/daw';
import { INSTRUMENT_CATEGORIES, INSTRUMENTS_LIST, INSTRUMENTS_META } from '../../audio/notes';

interface TrackListProps {
  tracks: Track[];
  selectedTrackId: string;
  bars: number;
  beatsPerBar: number;
  bpm: number;
  currentBeat: number;
  isRecordingAudio: boolean;
  recordingTrackId: string | null;
  recordingSeconds: number;
  isBouncing: boolean;
  onSelectTrack: (trackId: string) => void;
  onAddInstrumentTrack: (instrument: InstrumentType) => void;
  onAddAudioTrack: () => void;
  onBounceToAudioTrack: () => void;
  onUpdateTrack: (trackId: string, patch: Partial<Track>) => void;
  onDeleteTrack: (trackId: string) => void;
  onSeekBeat: (beat: number) => void;
  onStartMicRecord: (trackId: string) => void;
  onStopMicRecord: () => void;
  onImportAudioFile: (trackId: string, file: File) => void;
  onDeleteAudioClip: (trackId: string, clipId: string) => void;
  onMoveAudioClip: (trackId: string, clipId: string, newStartBeat: number) => void;
}

export default function TrackList({
  tracks,
  selectedTrackId,
  bars,
  beatsPerBar,
  bpm,
  currentBeat,
  isRecordingAudio,
  recordingTrackId,
  recordingSeconds,
  isBouncing,
  onSelectTrack,
  onAddInstrumentTrack,
  onAddAudioTrack,
  onBounceToAudioTrack,
  onUpdateTrack,
  onDeleteTrack,
  onSeekBeat,
  onStartMicRecord,
  onStopMicRecord,
  onImportAudioFile,
  onDeleteAudioClip,
  onMoveAudioClip,
}: TrackListProps) {
  const safeBpb = Math.max(1, beatsPerBar || 4);
  const totalBeats = bars * safeBpb;
  const secPerBeat = 60 / Math.max(40, bpm);
  const audioInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleRulerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const beat = (x / rect.width) * totalBeats;
    onSeekBeat(Math.round(beat * 4) / 4);
  };

  const renderClipWaveform = (clip: AudioClip, color: string) => {
    const peaks = clip.peaks.length > 0 ? clip.peaks : [0.2, 0.4, 0.3];
    return (
      <div className="w-full h-full flex items-center gap-[1px] px-1 overflow-hidden">
        {peaks.map((p, idx) => (
          <div
            key={idx}
            className="flex-1 rounded-full min-w-[1px]"
            style={{
              height: `${Math.max(12, Math.round(p * 86))}%`,
              backgroundColor: color,
              opacity: 0.9,
            }}
          />
        ))}
      </div>
    );
  };

  const playheadPercent = Math.min(100, Math.max(0, (currentBeat / totalBeats) * 100));

  return (
    <section className="flex flex-col bg-[#11141A] border-b border-[#242934] shrink-0 max-h-[34vh] min-h-[175px]">
      {/* Section Header */}
      <div className="px-3 py-1.5 bg-[#151921] border-b border-[#222732] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-zinc-200">المسارات والتوزيع</span>
          <span className="text-zinc-600">·</span>
          <span className="font-mono text-zinc-500 tabular-nums">
            {tracks.length} tracks · {bars}×{safeBpb}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex items-center gap-1 bg-[#1D222D] border border-[#2C3342] rounded-md px-1.5 h-7">
            <Plus className="w-3 h-3 text-amber-400 shrink-0" />
            <select
              defaultValue=""
              onChange={(e) => {
                const val = e.target.value as InstrumentType;
                if (val) {
                  onAddInstrumentTrack(val);
                  e.target.value = '';
                }
              }}
              aria-label="إضافة مسار آلة"
              className="bg-transparent text-[11px] font-medium text-zinc-200 focus:outline-none cursor-pointer pr-0.5"
            >
              <option value="" disabled className="bg-[#161921]">
                إضافة مسار آلة...
              </option>
              {INSTRUMENT_CATEGORIES.map((cat) => (
                <optgroup key={cat.id} label={cat.label} className="bg-[#161921] text-amber-400">
                  {INSTRUMENTS_LIST.filter((i) => i.category === cat.id).map((item) => (
                    <option key={item.type} value={item.type} className="bg-[#161921] text-zinc-100">
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onAddAudioTrack}
            className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[11px] font-medium bg-[#1D222D] hover:bg-[#272D3B] border border-[#2C3342] text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileAudio className="w-3 h-3 text-cyan-400" />
            <span>مسار صوتي</span>
          </button>

          <button
            type="button"
            onClick={onBounceToAudioTrack}
            disabled={isBouncing}
            title="دمج جميع المسارات المسموعة في مسار صوتي واحد"
            className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[11px] font-medium bg-cyan-500/12 hover:bg-cyan-500/22 border border-cyan-500/35 text-cyan-300 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Layers className="w-3 h-3" />
            <span>{isBouncing ? 'جارٍ الدمج...' : 'دمج المسارات'}</span>
          </button>
        </div>
      </div>

      {/* Tracks + Timeline Grid */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        {/* Timeline Ruler Row */}
        <div className="flex border-b border-[#222732] bg-[#0D1015] sticky top-0 z-10 h-6">
          <div className="w-[240px] sm:w-[270px] shrink-0 px-3 flex items-center text-[10px] font-mono text-zinc-500 border-l border-[#222732]">
            CHANNEL · M / S · VOL
          </div>
          <div
            dir="ltr"
            onClick={handleRulerClick}
            className="flex-1 relative cursor-pointer select-none"
            title="اضغط لنقل مؤشر التشغيل"
          >
            <div className="w-full h-full flex">
              {Array.from({ length: bars }).map((_, barIdx) => (
                <div
                  key={barIdx}
                  className="flex-1 border-r border-[#262C38] flex items-center justify-between px-1.5 text-[10px] font-mono text-zinc-500 tabular-nums"
                >
                  <span className="text-zinc-300 font-semibold">{barIdx + 1}</span>
                  {safeBpb >= 4 && (
                    <span className="hidden sm:inline text-zinc-600">
                      {barIdx + 1}.{Math.floor(safeBpb / 2) + 1}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none"
              style={{ left: `${playheadPercent}%` }}
            />
          </div>
        </div>

        {/* Track Rows */}
        {tracks.map((track) => {
          const isSelected = track.id === selectedTrackId;
          const isRecThisTrack = isRecordingAudio && recordingTrackId === track.id;

          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track.id)}
              className={`flex border-b border-[#1D222C] transition-colors h-[52px] cursor-pointer ${
                isSelected ? 'bg-[#191E28]' : 'bg-[#11141A] hover:bg-[#151921]'
              }`}
            >
              {/* Track Header */}
              <div
                className="w-[240px] sm:w-[270px] shrink-0 px-2.5 py-1 flex items-center gap-2 border-l border-[#222732]"
                style={{
                  boxShadow: isSelected ? `inset -3px 0 0 ${track.color}` : undefined,
                }}
              >
                <span
                  className="w-2 h-8 rounded-full shrink-0"
                  style={{ backgroundColor: track.color }}
                />

                <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-zinc-100 truncate">
                      {track.name}
                    </span>
                    <span className="text-[10px] text-zinc-500 shrink-0 truncate max-w-[82px]">
                      {track.kind === 'audio' ? 'Audio' : INSTRUMENTS_META[track.instrument].label}
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateTrack(track.id, { muted: !track.muted })}
                      title="كتم (Mute)"
                      className={`h-5 w-5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                        track.muted
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-[#0C0F14] text-zinc-500 hover:text-zinc-200 border border-[#252B37]'
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateTrack(track.id, { solo: !track.solo })}
                      title="منفرد (Solo)"
                      className={`h-5 w-5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                        track.solo
                          ? 'bg-sky-500 text-zinc-950'
                          : 'bg-[#0C0F14] text-zinc-500 hover:text-zinc-200 border border-[#252B37]'
                      }`}
                    >
                      S
                    </button>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={track.volume}
                      onChange={(e) =>
                        onUpdateTrack(track.id, { volume: Number(e.target.value) })
                      }
                      aria-label={`صوت ${track.name}`}
                      className="flex-1 min-w-[44px] h-1 accent-amber-400 cursor-pointer mx-0.5"
                    />

                    {track.kind === 'audio' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            isRecThisTrack ? onStopMicRecord() : onStartMicRecord(track.id)
                          }
                          title={isRecThisTrack ? 'إيقاف التسجيل' : 'تسجيل من الميكروفون'}
                          className={`h-5 w-5 rounded inline-flex items-center justify-center transition-colors cursor-pointer ${
                            isRecThisTrack
                              ? 'bg-rose-500 text-white animate-pulse'
                              : 'bg-[#0C0F14] text-rose-400 hover:bg-rose-500/20 border border-[#252B37]'
                          }`}
                        >
                          {isRecThisTrack ? (
                            <Square className="w-2.5 h-2.5 fill-current" />
                          ) : (
                            <Mic className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => audioInputRefs.current[track.id]?.click()}
                          title="استيراد ملف صوتي (MP3, WAV, OGG)"
                          className="h-5 w-5 rounded inline-flex items-center justify-center bg-[#0C0F14] text-cyan-400 hover:bg-cyan-500/20 border border-[#252B37] cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                        </button>
                        <input
                          ref={(el) => {
                            audioInputRefs.current[track.id] = el;
                          }}
                          type="file"
                          accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onImportAudioFile(track.id, f);
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteTrack(track.id)}
                      title="حذف المسار"
                      aria-label={`حذف ${track.name}`}
                      className="h-5 w-5 rounded inline-flex items-center justify-center text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Arrangement Lane */}
              <div
                dir="ltr"
                className="flex-1 relative overflow-hidden bg-[#0E1117]/70"
                onClick={(e) => {
                  onSelectTrack(track.id);
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                  const beat = (x / rect.width) * totalBeats;
                  onSeekBeat(Math.round(beat * 4) / 4);
                }}
              >
                {/* Bar lines */}
                <div className="absolute inset-0 flex pointer-events-none">
                  {Array.from({ length: bars }).map((_, barIdx) => (
                    <div
                      key={barIdx}
                      className="flex-1 border-r border-[#1F2530]"
                    />
                  ))}
                </div>

                {/* Instrument Note Mini-Map */}
                {track.kind === 'instrument' && track.notes.length > 0 && (
                  <div className="absolute inset-y-1.5 inset-x-0 pointer-events-none">
                    <div
                      className="absolute inset-y-0 left-0 right-0 mx-0.5 rounded border border-white/10"
                      style={{ backgroundColor: `${track.color}14` }}
                    />
                    {track.notes.map((n) => {
                      if (n.startBeat >= totalBeats) return null;
                      const leftPct = (n.startBeat / totalBeats) * 100;
                      const widthPct = Math.max(0.7, (n.durationBeats / totalBeats) * 100);
                      const minPitch = track.instrument === 'drums' ? 35 : 33;
                      const maxPitch = track.instrument === 'drums' ? 47 : 78;
                      const ratio = 1 - Math.max(0, Math.min(1, (n.pitch - minPitch) / (maxPitch - minPitch)));
                      return (
                        <div
                          key={n.id}
                          className="absolute h-[3px] rounded-[1px]"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            top: `${Math.round(8 + ratio * 80)}%`,
                            backgroundColor: track.color,
                            opacity: track.muted ? 0.3 : 0.9,
                          }}
                        />
                      );
                    })}
                  </div>
                )}

                {/* Audio Clips Waveform */}
                {track.kind === 'audio' && (
                  <>
                    {track.audioClips.map((clip) => {
                      const clipBeats = clip.durationSec / secPerBeat;
                      const leftPct = (clip.startBeat / totalBeats) * 100;
                      const widthPct = Math.max(2, (clipBeats / totalBeats) * 100);

                      return (
                        <div
                          key={clip.id}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            if ((e.target as HTMLElement).closest('button')) return;
                            e.stopPropagation();
                            const lane = e.currentTarget.parentElement;
                            if (!lane) return;
                            const laneRect = lane.getBoundingClientRect();
                            const startX = e.clientX;
                            const origBeat = clip.startBeat;
                            const onMove = (mv: PointerEvent) => {
                              const dx = mv.clientX - startX;
                              const deltaBeats = (dx / laneRect.width) * totalBeats;
                              const snapped = Math.max(
                                0,
                                Math.min(totalBeats - 0.5, Math.round((origBeat + deltaBeats) * 4) / 4)
                              );
                              onMoveAudioClip(track.id, clip.id, snapped);
                            };
                            const onUp = () => {
                              window.removeEventListener('pointermove', onMove);
                              window.removeEventListener('pointerup', onUp);
                            };
                            window.addEventListener('pointermove', onMove);
                            window.addEventListener('pointerup', onUp);
                          }}
                          className="absolute top-1 bottom-1 rounded-md border overflow-hidden cursor-grab active:cursor-grabbing group"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: `${track.color}22`,
                            borderColor: `${track.color}90`,
                          }}
                        >
                          {renderClipWaveform(clip, track.color)}
                          <span className="absolute top-0.5 left-1.5 text-[9px] font-medium text-zinc-100 bg-black/50 px-1 rounded truncate max-w-[80%] pointer-events-none">
                            {clip.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteAudioClip(track.id, clip.id)}
                            title="حذف المقطع الصوتي"
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded bg-black/70 text-zinc-200 hover:text-rose-400 inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      );
                    })}

                    {isRecThisTrack && (
                      <div className="absolute inset-1 rounded-md border border-rose-500 bg-rose-500/15 flex items-center justify-center gap-2 text-xs font-mono text-rose-300">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        <span>REC {recordingSeconds.toFixed(1)}s</span>
                      </div>
                    )}

                    {track.audioClips.length === 0 && !isRecThisTrack && (
                      <div className="absolute inset-0 flex items-center justify-center text-[11px] text-zinc-600 pointer-events-none">
                        اضغط زر الميكروفون للتسجيل أو استيراد MP3 / WAV / OGG
                      </div>
                    )}
                  </>
                )}

                {/* Playhead */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400/90 pointer-events-none"
                  style={{ left: `${playheadPercent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
