import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowRightToLine,
  Circle,
  Download,
  FileJson,
  FolderOpen,
  Layers,
  LayoutGrid,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  SlidersVertical,
  Square,
  Timer,
  Upload,
  Volume2,
} from 'lucide-react';
import { DawProject, TransportState, WorkspacePanel } from '../../types/daw';
import { formatBeatsPosition, formatSeconds, TIME_SIGNATURES } from '../../audio/notes';
import { audioEngine } from '../../audio/audioEngine';

interface TransportBarProps {
  project: DawProject;
  transport: TransportState;
  workspacePanel: WorkspacePanel;
  currentBeat: number;
  isRecordingNotes: boolean;
  stepEntryMode: boolean;
  isExportingWav: boolean;
  isBouncing: boolean;
  onProjectNameChange: (name: string) => void;
  onWorkspacePanelChange: (panel: WorkspacePanel) => void;
  onPlayPause: () => void;
  onStop: () => void;
  onToggleRecordNotes: () => void;
  onToggleStepEntry: () => void;
  onToggleLoop: () => void;
  onToggleMetronome: () => void;
  onBpmChange: (bpm: number) => void;
  onBarsChange: (bars: number) => void;
  onTimeSignatureChange: (beatsPerBar: number, beatUnit: 4 | 8) => void;
  onMasterVolumeChange: (val: number) => void;
  onLoadDemo: () => void;
  onNewProject: () => void;
  onSaveLocal: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onBounceToAudioTrack: () => void;
  onExportWav: () => void;
}

export default function TransportBar({
  project,
  transport,
  workspacePanel,
  currentBeat,
  isRecordingNotes,
  stepEntryMode,
  isExportingWav,
  isBouncing,
  onProjectNameChange,
  onWorkspacePanelChange,
  onPlayPause,
  onStop,
  onToggleRecordNotes,
  onToggleStepEntry,
  onToggleLoop,
  onToggleMetronome,
  onBpmChange,
  onBarsChange,
  onTimeSignatureChange,
  onMasterVolumeChange,
  onLoadDemo,
  onNewProject,
  onSaveLocal,
  onExportJson,
  onImportJson,
  onBounceToAudioTrack,
  onExportWav,
}: TransportBarProps) {
  const [meterLevel, setMeterLevel] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const level = audioEngine.getMasterLevel();
      setMeterLevel((prev) => (level > prev ? level : Math.max(0, prev * 0.84)));
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [menuOpen]);

  const secondsElapsed = currentBeat * (60 / Math.max(40, project.bpm));
  const timeSigValue = `${project.beatsPerBar}/${project.beatUnit}`;

  const handleJsonChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
    }
    e.target.value = '';
    setMenuOpen(false);
  };

  return (
    <header className="shrink-0 bg-[#12151B] border-b border-[#242934] px-3 sm:px-4 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 select-none">
      {/* Zone 1: Brand & Project Title + View Switch */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <span className="w-7 h-7 rounded-md bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-[#0E1014] font-mono font-bold text-xs">
            ♪
          </span>
          <span className="font-display font-bold text-sm tracking-tight text-zinc-100 whitespace-nowrap">
            نَغَم Studio
          </span>
        </div>

        <input
          type="text"
          value={project.name}
          onChange={(e) => onProjectNameChange(e.target.value)}
          aria-label="اسم المشروع"
          className="hidden sm:block h-7 px-2 rounded bg-transparent hover:bg-[#1B2029] focus:bg-[#1B2029] border border-transparent focus:border-amber-500/60 text-xs font-medium text-zinc-200 focus:outline-none w-32 md:w-36 truncate"
        />

        {/* Workspace View Switcher: Editor vs Mixer */}
        <div className="flex items-center p-0.5 rounded-lg bg-[#0B0D11] border border-[#232833] shrink-0">
          <button
            type="button"
            onClick={() => onWorkspacePanelChange('editor')}
            className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              workspacePanel === 'editor'
                ? 'bg-[#252C3A] text-amber-400'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>التوزيع</span>
          </button>
          <button
            type="button"
            onClick={() => onWorkspacePanelChange('mixer')}
            className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              workspacePanel === 'mixer'
                ? 'bg-[#252C3A] text-amber-400'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <SlidersVertical className="w-3.5 h-3.5 shrink-0" />
            <span>الميكسر</span>
          </button>
        </div>
      </div>

      {/* Zone 2: Transport Cluster + Measure / Time Signature + Readout */}
      <div className="flex items-center gap-2 flex-wrap justify-center">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0D11] border border-[#232833]" dir="ltr">
          <button
            type="button"
            onClick={onStop}
            title="إيقاف والعودة للبداية (Esc)"
            aria-label="إيقاف"
            className="h-7 w-7 inline-flex items-center justify-center rounded text-zinc-300 hover:text-white hover:bg-[#1E232D] transition-colors cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>

          <button
            type="button"
            onClick={onPlayPause}
            title="تشغيل / إيقاف مؤقت (Space)"
            aria-label={transport === 'playing' ? 'إيقاف مؤقت' : 'تشغيل'}
            className={`h-7 w-8 inline-flex items-center justify-center rounded transition-colors cursor-pointer ${
              transport === 'playing'
                ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                : 'text-emerald-400 hover:bg-emerald-500/15'
            }`}
          >
            {transport === 'playing' ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleRecordNotes}
            title="تسجيل النوتات الحي مع التشغيل"
            aria-label="تسجيل النوتات"
            className={`h-7 w-7 inline-flex items-center justify-center rounded transition-colors cursor-pointer ${
              isRecordingNotes
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'text-rose-400 hover:bg-rose-500/15'
            }`}
          >
            <Circle className={`w-3.5 h-3.5 fill-current ${isRecordingNotes ? 'animate-pulse' : ''}`} />
          </button>

          <div className="w-px h-4 bg-[#232833] mx-0.5" />

          <button
            type="button"
            onClick={onToggleStepEntry}
            title="وضع الإضافة المتتالية (خطوة بخطوة)"
            aria-label="إضافة متتالية"
            className={`h-7 px-2 inline-flex items-center gap-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              stepEntryMode
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#1E232D]'
            }`}
          >
            <ArrowRightToLine className="w-3 h-3" />
            <span>STEP</span>
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            title="تكرار المقطع (Loop)"
            aria-label="تكرار"
            className={`h-7 w-7 inline-flex items-center justify-center rounded transition-colors cursor-pointer ${
              project.loop
                ? 'bg-amber-500/20 text-amber-400'
                : 'text-zinc-500 hover:text-zinc-200 hover:bg-[#1E232D]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleMetronome}
            title="المترونوم (Metronome)"
            aria-label="المترونوم"
            className={`h-7 w-7 inline-flex items-center justify-center rounded transition-colors cursor-pointer ${
              project.metronome
                ? 'bg-sky-500/20 text-sky-400'
                : 'text-zinc-500 hover:text-zinc-200 hover:bg-[#1E232D]'
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Digital Position Readout */}
        <div
          dir="ltr"
          className="h-9 px-2.5 rounded-lg bg-[#090B0E] border border-[#232833] flex items-center gap-2.5 font-mono tabular-nums"
        >
          <div className="flex flex-col leading-none">
            <span className="text-[8px] text-zinc-500 tracking-wider">BAR:BEAT</span>
            <span className="text-xs sm:text-sm font-semibold text-amber-400 mt-0.5">
              {formatBeatsPosition(currentBeat, project.beatsPerBar)}
            </span>
          </div>
          <div className="w-px h-5 bg-[#232833]" />
          <div className="hidden sm:flex flex-col leading-none">
            <span className="text-[8px] text-zinc-500 tracking-wider">TIME</span>
            <span className="text-xs sm:text-sm font-medium text-zinc-200 mt-0.5">
              {formatSeconds(secondsElapsed)}
            </span>
          </div>
        </div>

        {/* BPM + Time Signature + Measure Length Controls */}
        <div
          dir="ltr"
          className="h-9 px-2 rounded-lg bg-[#0B0D11] border border-[#232833] flex items-center gap-2 font-mono tabular-nums"
        >
          {/* BPM */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onBpmChange(Math.max(50, project.bpm - 1))}
              className="w-5 h-5 rounded text-xs text-zinc-400 hover:text-white hover:bg-[#1E232D] cursor-pointer"
              aria-label="خفض BPM"
            >
              -
            </button>
            <div className="flex flex-col items-center leading-none">
              <input
                type="number"
                min={50}
                max={200}
                value={project.bpm}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isNaN(v)) onBpmChange(Math.max(50, Math.min(200, v)));
                }}
                aria-label="BPM"
                className="w-10 text-center text-xs sm:text-sm font-semibold text-zinc-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="text-[8px] text-zinc-500">BPM</span>
            </div>
            <button
              type="button"
              onClick={() => onBpmChange(Math.min(200, project.bpm + 1))}
              className="w-5 h-5 rounded text-xs text-zinc-400 hover:text-white hover:bg-[#1E232D] cursor-pointer"
              aria-label="رفع BPM"
            >
              +
            </button>
          </div>

          <div className="w-px h-5 bg-[#232833]" />

          {/* Time Signature */}
          <select
            value={timeSigValue}
            onChange={(e) => {
              const [num, unit] = e.target.value.split('/').map(Number);
              onTimeSignatureChange(num, unit === 8 ? 8 : 4);
            }}
            aria-label="الميزان الإيقاعي"
            title="الميزان الإيقاعي (طول المازورة بالنبضات)"
            className="h-6 px-1.5 rounded bg-[#161921] text-[11px] font-semibold text-amber-300 border border-[#262B36] focus:outline-none cursor-pointer"
          >
            {TIME_SIGNATURES.map((ts) => (
              <option key={ts.label} value={ts.label}>
                {ts.label}
              </option>
            ))}
          </select>

          <div className="w-px h-5 bg-[#232833]" />

          {/* Bar Count - / + */}
          <div className="flex items-center gap-1" title="مد أو تقصير عدد المازورات">
            <button
              type="button"
              onClick={() => onBarsChange(Math.max(1, project.bars - 1))}
              className="w-5 h-5 rounded text-xs text-zinc-400 hover:text-white hover:bg-[#1E232D] cursor-pointer"
              aria-label="تقصير المازورات"
            >
              -
            </button>
            <span className="text-[11px] font-semibold text-zinc-200 min-w-[38px] text-center whitespace-nowrap">
              {project.bars} {project.bars === 1 ? 'Bar' : 'Bars'}
            </span>
            <button
              type="button"
              onClick={() => onBarsChange(Math.min(16, project.bars + 1))}
              className="w-5 h-5 rounded text-xs text-zinc-400 hover:text-white hover:bg-[#1E232D] cursor-pointer"
              aria-label="مد المازورات"
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Zone 3: Master Level + Bounce + Project & Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Master Volume & Live Peak Meter */}
        <div className="hidden 2xl:flex items-center gap-2 px-2 h-9 rounded-lg bg-[#0B0D11] border border-[#232833]">
          <Volume2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={project.masterVolume}
            onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
            aria-label="صوت الماستر"
            className="w-14 accent-emerald-500 cursor-pointer h-1.5"
          />
          <div className="w-10 h-2 rounded-full bg-[#1C2029] overflow-hidden" title="مستوى الخرج">
            <div
              className={`h-full transition-[width] duration-75 ${
                meterLevel > 0.88
                  ? 'bg-rose-500'
                  : meterLevel > 0.65
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.round(meterLevel * 100)}%` }}
            />
          </div>
        </div>

        {/* Project Menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium bg-[#1B202A] hover:bg-[#242A36] border border-[#2C3240] text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>المشروع</span>
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-10 z-50 w-56 rounded-xl bg-[#161921] border border-[#2A303D] shadow-2xl p-1.5 text-xs text-zinc-200">
              <button
                type="button"
                onClick={() => {
                  onBounceToAudioTrack();
                  setMenuOpen(false);
                }}
                disabled={isBouncing}
                className="w-full px-3 py-2 rounded-lg flex items-center gap-2 hover:bg-[#232836] text-right cursor-pointer disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span>دمج كل المسارات في مسار صوتي</span>
              </button>
              <div className="my-1 border-t border-[#262B36]" />
              <button
                type="button"
                onClick={() => {
                  onLoadDemo();
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-2 rounded-lg flex items-center gap-2 hover:bg-[#232836] text-right cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                <span>تحميل المشروع التجريبي (حجاز)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNewProject();
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-2 rounded-lg flex items-center gap-2 hover:bg-[#232836] text-right cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                <span>مشروع فارغ جديد</span>
              </button>
              <div className="my-1 border-t border-[#262B36]" />
              <button
                type="button"
                onClick={() => {
                  onSaveLocal();
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-2 rounded-lg flex items-center gap-2 hover:bg-[#232836] text-right cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-sky-400" />
                <span>حفظ محلياً (LocalStorage)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  setMenuOpen(false);
                }}
                className="w-full px-3 py-2 rounded-lg flex items-center gap-2 hover:bg-[#232836] text-right cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-violet-400" />
                <span>تصدير المشروع (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full px-3 py-2 rounded-lg flex items-center gap-2 hover:bg-[#232836] text-right cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-zinc-400" />
                <span>استيراد مشروع (JSON)</span>
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleJsonChange}
            className="sr-only"
          />
        </div>

        {/* Export WAV Primary CTA */}
        <button
          type="button"
          onClick={onExportWav}
          disabled={isExportingWav}
          className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isExportingWav ? 'جارٍ التصدير...' : 'تصدير WAV'}</span>
        </button>
      </div>
    </header>
  );
}
