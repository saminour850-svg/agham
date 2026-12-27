import { useRef } from 'react';
import { Mic, Square, Trash2, Upload } from 'lucide-react';
import { Track } from '../../types/daw';

interface AudioTrackPanelProps {
  track: Track;
  isRecordingAudio: boolean;
  recordingTrackId: string | null;
  recordingSeconds: number;
  micError: string | null;
  onStartMicRecord: (trackId: string) => void;
  onStopMicRecord: () => void;
  onImportAudioFile: (trackId: string, file: File) => void;
  onDeleteAudioClip: (trackId: string, clipId: string) => void;
}

export default function AudioTrackPanel({
  track,
  isRecordingAudio,
  recordingTrackId,
  recordingSeconds,
  micError,
  onStartMicRecord,
  onStopMicRecord,
  onImportAudioFile,
  onDeleteAudioClip,
}: AudioTrackPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const isRecThis = isRecordingAudio && recordingTrackId === track.id;

  return (
    <div className="flex-1 min-h-0 overflow-auto bg-[#0C0F14] p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#141821] border border-[#242A37] rounded-xl p-4">
        <div>
          <h3 className="text-sm font-bold text-zinc-100">
            مسار صوتي: {track.name}
          </h3>
          <p className="text-xs text-zinc-400 mt-1">
            سجّل صوتك أو آلتك الحقيقية مباشرة من الميكروفون أو استورد ملفاً صوتياً (MP3, WAV, OGG).
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => (isRecThis ? onStopMicRecord() : onStartMicRecord(track.id))}
            className={`h-10 px-4 rounded-lg inline-flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isRecThis
                ? 'bg-rose-500 hover:bg-rose-400 text-white animate-pulse'
                : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40'
            }`}
          >
            {isRecThis ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>إيقاف التسجيل ({recordingSeconds.toFixed(1)}ث)</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>تسجيل من الميكروفون</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="h-10 px-4 rounded-lg inline-flex items-center gap-2 text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>استيراد ملف صوتي</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportAudioFile(track.id, f);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </div>
      </div>

      {micError && (
        <div
          role="alert"
          className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/35 rounded-lg px-4 py-3"
        >
          {micError}
        </div>
      )}

      {track.audioClips.length === 0 ? (
        <div className="flex-1 min-h-[160px] rounded-xl border border-dashed border-[#272D3B] bg-[#101319] flex flex-col items-center justify-center text-center gap-2 p-6">
          <p className="text-sm font-medium text-zinc-300">لا توجد مقاطع صوتية على هذا المسار بعد</p>
          <p className="text-xs text-zinc-500 max-w-md">
            اضغط "تسجيل من الميكروفون" للبدء بتسجيل فوكال أو إيقاع مباشر، أو اختر ملف MP3 / WAV / OGG من جهازك ليظهر بموجته الصوتية على المسار.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {track.audioClips.map((clip) => (
            <div
              key={clip.id}
              className="rounded-xl bg-[#131720] border border-[#262C39] p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-100 truncate">{clip.name}</p>
                  <p className="text-[11px] font-mono text-zinc-500 tabular-nums mt-0.5">
                    Start: Beat {clip.startBeat.toFixed(2)} · Duration: {clip.durationSec.toFixed(2)}s
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteAudioClip(track.id, clip.id)}
                  className="h-8 px-2.5 rounded-md inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              </div>
              <div className="h-16 rounded-lg bg-[#0A0D12] border border-[#1E2430] px-2 flex items-center gap-[2px] overflow-hidden">
                {clip.peaks.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex-1 rounded-full min-w-[1px]"
                    style={{
                      height: `${Math.max(8, Math.round(p * 88))}%`,
                      backgroundColor: track.color,
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
