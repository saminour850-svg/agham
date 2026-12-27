import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioClip,
  DawProject,
  InstrumentType,
  MidiNote,
  Track,
  TransportState,
  WorkspacePanel,
} from './types/daw';
import {
  DRUM_KEY_MAP,
  INSTRUMENTS_META,
  KEYBOARD_NOTE_MAP,
  RHYTHM_PRESETS,
  TRACK_COLORS,
  uid,
} from './audio/notes';
import { audioEngine } from './audio/audioEngine';
import { extractWaveformPeaks } from './audio/synthEngine';
import { encodeAudioBufferToWav, renderProjectToAudioBuffer, renderProjectToWav } from './audio/wavExport';
import { createDemoProject, createEmptyProject } from './data/demoProject';
import {
  blobToDataUrl,
  downloadBlob,
  loadSavedProject,
  saveProjectToLocalStorage,
} from './utils/dawStorage';
import TransportBar from './components/daw/TransportBar';
import TrackList from './components/daw/TrackList';
import ChannelInspector from './components/daw/ChannelInspector';
import PianoRoll from './components/daw/PianoRoll';
import MixerConsole from './components/daw/MixerConsole';
import InteractiveKeyboard from './components/daw/InteractiveKeyboard';
import AudioTrackPanel from './components/daw/AudioTrackPanel';

const KEY_CODE_OFFSET_MAP = new Map<string, number>();
KEYBOARD_NOTE_MAP.forEach((entry) => KEY_CODE_OFFSET_MAP.set(entry.code, entry.offset));

const DRUM_CODE_MAP: Record<string, number> = {
  Digit1: 35, // Dum (Tabla)
  Digit2: 40, // Tak (Tabla)
  Digit3: 41, // Ka (Tabla)
  Digit4: 44, // Riq / Shaker
  KeyA: 36, // Kick
  KeyS: 38, // Snare
  KeyD: 39, // Clap
  KeyF: 42, // Closed HH
  KeyG: 46, // Open HH
  KeyH: 45, // Tom
};

export default function App() {
  const [project, setProject] = useState<DawProject>(() => loadSavedProject());
  const [selectedTrackId, setSelectedTrackId] = useState<string>(() => {
    const initial = loadSavedProject();
    return initial.tracks.find((t) => t.instrument === 'oud')?.id || initial.tracks[0]?.id || '';
  });

  const [workspacePanel, setWorkspacePanel] = useState<WorkspacePanel>('editor');
  const [transport, setTransport] = useState<TransportState>('stopped');
  const [currentBeat, setCurrentBeat] = useState(0);
  const [activePitchesByTrack, setActivePitchesByTrack] = useState<Record<string, number[]>>({});
  const [pressedPitches, setPressedPitches] = useState<number[]>([]);
  const [isRecordingNotes, setIsRecordingNotes] = useState(false);

  // Sequential Step-by-Step Entry state
  const [stepEntryMode, setStepEntryMode] = useState(false);
  const [stepCursorBeat, setStepCursorBeat] = useState(0);
  const [stepNoteLength, setStepNoteLength] = useState(0.5);

  const [baseOctave, setBaseOctave] = useState(3);
  const [keyboardCollapsed, setKeyboardCollapsed] = useState(false);
  const [isExportingWav, setIsExportingWav] = useState(false);
  const [isBouncing, setIsBouncing] = useState(false);

  // Audio Recording state
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingTrackId, setRecordingTrackId] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  // Refs for low-latency callbacks without stale closures
  const projectRef = useRef(project);
  const transportRef = useRef(transport);
  const isRecordingNotesRef = useRef(isRecordingNotes);
  const stepEntryModeRef = useRef(stepEntryMode);
  const stepCursorBeatRef = useRef(stepCursorBeat);
  const stepNoteLengthRef = useRef(stepNoteLength);
  const selectedTrackIdRef = useRef(selectedTrackId);
  const baseOctaveRef = useRef(baseOctave);
  const activeKeyDownNotesRef = useRef<Map<number, { trackId: string; startBeat: number; startMs: number }>>(new Map());
  const pressedKeysCodesRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recStartBeatRef = useRef<number>(0);

  useEffect(() => {
    projectRef.current = project;
    audioEngine.syncProject(project);
    saveProjectToLocalStorage(project);
  }, [project]);

  useEffect(() => {
    transportRef.current = transport;
  }, [transport]);

  useEffect(() => {
    isRecordingNotesRef.current = isRecordingNotes;
  }, [isRecordingNotes]);

  useEffect(() => {
    stepEntryModeRef.current = stepEntryMode;
  }, [stepEntryMode]);

  useEffect(() => {
    stepCursorBeatRef.current = stepCursorBeat;
  }, [stepCursorBeat]);

  useEffect(() => {
    stepNoteLengthRef.current = stepNoteLength;
  }, [stepNoteLength]);

  useEffect(() => {
    selectedTrackIdRef.current = selectedTrackId;
  }, [selectedTrackId]);

  useEffect(() => {
    baseOctaveRef.current = baseOctave;
  }, [baseOctave]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Register audio engine callbacks once
  useEffect(() => {
    audioEngine.setCallbacks(
      (beat, activeByTrack) => {
        setCurrentBeat(beat);
        setActivePitchesByTrack(activeByTrack);
      },
      () => {
        setTransport('stopped');
        setCurrentBeat(0);
        setActivePitchesByTrack({});
      }
    );

    return () => {
      audioEngine.dispose();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Hydrate embedded dataUrl audio clips when loading a project
  const hydrateAudioClips = useCallback(async (proj: DawProject) => {
    for (const track of proj.tracks) {
      if (track.kind !== 'audio') continue;
      for (const clip of track.audioClips) {
        if (!clip.dataUrl) continue;
        if (audioEngine.getAudioBuffers().has(clip.id)) continue;
        try {
          const buf = await audioEngine.decodeAudioFromDataUrl(clip.dataUrl);
          audioEngine.setAudioBuffer(clip.id, buf);
        } catch {
          // Ignore malformed audio dataUrl
        }
      }
    }
  }, []);

  useEffect(() => {
    hydrateAudioClips(project);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedTrack = useMemo(
    () => project.tracks.find((t) => t.id === selectedTrackId) || project.tracks[0],
    [project.tracks, selectedTrackId]
  );

  // Keep selectedTrackId valid if deleted
  useEffect(() => {
    if (!project.tracks.some((t) => t.id === selectedTrackId) && project.tracks.length > 0) {
      setSelectedTrackId(project.tracks[0].id);
    }
  }, [project.tracks, selectedTrackId]);

  const totalBeats = project.bars * Math.max(1, project.beatsPerBar);

  // Clamp playhead / cursor whenever totalBeats shrinks
  useEffect(() => {
    if (currentBeat > totalBeats) {
      audioEngine.seek(0);
      setCurrentBeat(0);
    }
    if (stepCursorBeat >= totalBeats) {
      setStepCursorBeat(Math.max(0, totalBeats - project.snap));
    }
  }, [totalBeats, currentBeat, stepCursorBeat, project.snap]);

  // Transport controls
  const handlePlayPause = useCallback(async () => {
    try {
      if (transportRef.current === 'playing') {
        const pausedBeat = audioEngine.pause();
        setCurrentBeat(pausedBeat);
        setTransport('paused');
        setActivePitchesByTrack({});
      } else {
        const startBeat = transportRef.current === 'paused' ? audioEngine.getCurrentBeat() : 0;
        await audioEngine.start(startBeat);
        setTransport('playing');
      }
    } catch {
      notify('تعذّر تشغيل الصوت — تأكد من سماح المتصفح بتشغيل الصوت.');
    }
  }, [notify]);

  const handleStop = useCallback(() => {
    audioEngine.stop();
    setTransport('stopped');
    setCurrentBeat(0);
    setActivePitchesByTrack({});
    activeKeyDownNotesRef.current.clear();
    setPressedPitches([]);
  }, []);

  const handleSeekBeat = useCallback((beat: number) => {
    audioEngine.seek(beat);
    setCurrentBeat(beat);
  }, []);

  // Measure / Bar / Time Signature controls
  const handleBarsChange = useCallback((nextBars: number) => {
    const clamped = Math.max(1, Math.min(16, Math.round(nextBars)));
    setProject((prev) => ({
      ...prev,
      bars: clamped,
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const handleTimeSignatureChange = useCallback(
    (beatsPerBar: number, beatUnit: 4 | 8) => {
      const clampedBpb = Math.max(2, Math.min(8, beatsPerBar));
      setProject((prev) => ({
        ...prev,
        beatsPerBar: clampedBpb,
        beatUnit,
        updatedAt: new Date().toISOString(),
      }));
      notify(`تم ضبط الميزان على ${clampedBpb}/${beatUnit}`);
    },
    [notify]
  );

  const handleAppendBar = useCallback(() => {
    const prev = projectRef.current;
    if (prev.bars >= 16) {
      notify('الحد الأقصى 16 مازورة');
      return;
    }
    const newBarStart = prev.bars * prev.beatsPerBar;
    setProject((p) => ({
      ...p,
      bars: Math.min(16, p.bars + 1),
      updatedAt: new Date().toISOString(),
    }));
    setStepCursorBeat(newBarStart);
    notify(`تمت إضافة المازورة رقم ${prev.bars + 1}`);
  }, [notify]);

  const handleDuplicateLastBar = useCallback(
    (trackId: string) => {
      const prev = projectRef.current;
      const bpb = Math.max(1, prev.beatsPerBar);
      const track = prev.tracks.find((t) => t.id === trackId);
      if (!track || track.kind !== 'instrument') return;
      if (prev.bars >= 16) {
        notify('الحد الأقصى 16 مازورة');
        return;
      }

      const lastBarStart = (prev.bars - 1) * bpb;
      const notesInLastBar = track.notes.filter(
        (n) => n.startBeat >= lastBarStart - 0.01 && n.startBeat < lastBarStart + bpb
      );

      // If last bar is empty, copy bar 1 instead for smoother workflow
      const sourceBarStart = notesInLastBar.length > 0 ? lastBarStart : 0;
      const sourceNotes = track.notes.filter(
        (n) => n.startBeat >= sourceBarStart - 0.01 && n.startBeat < sourceBarStart + bpb
      );

      const newBarStart = prev.bars * bpb;
      const duplicated: MidiNote[] = sourceNotes.map((n) => ({
        ...n,
        id: uid('n'),
        startBeat: newBarStart + (n.startBeat - sourceBarStart),
      }));

      setProject((p) => ({
        ...p,
        bars: Math.min(16, p.bars + 1),
        updatedAt: new Date().toISOString(),
        tracks: p.tracks.map((t) =>
          t.id === trackId ? { ...t, notes: [...t.notes, ...duplicated] } : t
        ),
      }));
      setStepCursorBeat(newBarStart);
      notify(`تم نسخ المازورة إلى المازورة رقم ${prev.bars + 1}`);
    },
    [notify]
  );

  const handleStretchTrackNotes = useCallback(
    (trackId: string, factor: 2 | 0.5) => {
      setProject((prev) => {
        const bpb = Math.max(1, prev.beatsPerBar);
        const maxBeats = prev.bars * bpb;
        let requiredBars = prev.bars;

        const nextTracks = prev.tracks.map((t) => {
          if (t.id !== trackId || t.kind !== 'instrument') return t;
          const nextNotes = t.notes
            .map((n) => {
              const newStart = Math.round(n.startBeat * factor * 4) / 4;
              const newDur = Math.max(0.25, Math.round(n.durationBeats * factor * 4) / 4);
              const endBeat = newStart + newDur;
              if (endBeat > maxBeats && factor === 2) {
                requiredBars = Math.min(16, Math.max(requiredBars, Math.ceil(endBeat / bpb)));
              }
              return { ...n, startBeat: newStart, durationBeats: newDur };
            })
            .filter((n) => n.startBeat < requiredBars * bpb);
          return { ...t, notes: nextNotes };
        });

        return {
          ...prev,
          bars: requiredBars,
          updatedAt: new Date().toISOString(),
          tracks: nextTracks,
        };
      });
      notify(factor === 2 ? 'تم مدّ جملة المسار للضعف (×2)' : 'تم تقصير جملة المسار للنصف (÷2)');
    },
    [notify]
  );

  // Track CRUD
  const handleUpdateTrack = useCallback((trackId: string, patch: Partial<Track>) => {
    setProject((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
    }));
  }, []);

  const handleAddInstrumentTrack = useCallback(
    (instrument: InstrumentType) => {
      const meta = INSTRUMENTS_META[instrument];
      const newTrack: Track = {
        id: uid('trk'),
        name: `${meta.label} ${projectRef.current.tracks.length + 1}`,
        kind: 'instrument',
        instrument,
        color: TRACK_COLORS[projectRef.current.tracks.length % TRACK_COLORS.length],
        volume: 0.78,
        pan: 0,
        cutoff: meta.defaultCutoff,
        reverb: meta.defaultReverb,
        delay: meta.defaultDelay,
        muted: false,
        solo: false,
        notes: [],
        audioClips: [],
      };
      setProject((prev) => ({
        ...prev,
        tracks: [...prev.tracks, newTrack],
      }));
      setSelectedTrackId(newTrack.id);
      audioEngine.previewInstrument(instrument, 62).catch(() => {});
      notify(`تمت إضافة مسار "${newTrack.name}"`);
    },
    [notify]
  );

  const handleAddAudioTrack = useCallback(() => {
    const newTrack: Track = {
      id: uid('trk'),
      name: `مسار صوتي ${projectRef.current.tracks.filter((t) => t.kind === 'audio').length + 1}`,
      kind: 'audio',
      instrument: 'piano',
      color: '#22D3EE',
      volume: 0.9,
      pan: 0,
      cutoff: 16000,
      reverb: 0.16,
      delay: 0.06,
      muted: false,
      solo: false,
      notes: [],
      audioClips: [],
    };
    setProject((prev) => ({
      ...prev,
      tracks: [...prev.tracks, newTrack],
    }));
    setSelectedTrackId(newTrack.id);
    notify(`تمت إضافة "${newTrack.name}"`);
  }, [notify]);

  const handleDeleteTrack = useCallback(
    (trackId: string) => {
      const track = projectRef.current.tracks.find((t) => t.id === trackId);
      if (!track) return;
      if (projectRef.current.tracks.length <= 1) {
        notify('لا يمكن حذف المسار الوحيد في المشروع');
        return;
      }
      track.audioClips.forEach((clip) => audioEngine.removeAudioBuffer(clip.id));
      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.filter((t) => t.id !== trackId),
      }));
      notify(`تم حذف مسار "${track.name}"`);
    },
    [notify]
  );

  // Notes CRUD
  const handleAddNote = useCallback(
    (trackId: string, pitch: number, startBeat: number, durationBeats: number, velocity = 0.84) => {
      const newNote: MidiNote = {
        id: uid('n'),
        pitch,
        startBeat,
        durationBeats,
        velocity,
      };
      setProject((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        tracks: prev.tracks.map((t) => {
          if (t.id !== trackId) return t;
          const exists = t.notes.some(
            (n) => n.pitch === pitch && Math.abs(n.startBeat - startBeat) < 0.04
          );
          if (exists) return t;
          return { ...t, notes: [...t.notes, newNote] };
        }),
      }));
    },
    []
  );

  const handleUpdateNote = useCallback(
    (trackId: string, noteId: string, patch: Partial<MidiNote>) => {
      setProject((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        tracks: prev.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                notes: t.notes.map((n) => (n.id === noteId ? { ...n, ...patch } : n)),
              }
            : t
        ),
      }));
    },
    []
  );

  const handleDeleteNote = useCallback((trackId: string, noteId: string) => {
    setProject((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      tracks: prev.tracks.map((t) =>
        t.id === trackId ? { ...t, notes: t.notes.filter((n) => n.id !== noteId) } : t
      ),
    }));
  }, []);

  const handleClearTrackNotes = useCallback(
    (trackId: string) => {
      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, notes: [] } : t)),
      }));
      notify('تم مسح نوتات المسار');
    },
    [notify]
  );

  // Rhythm preset loader for Drum Track
  const handleApplyRhythmPreset = useCallback(
    (presetId: string) => {
      const preset = RHYTHM_PRESETS.find((p) => p.id === presetId);
      const track = projectRef.current.tracks.find((t) => t.id === selectedTrackIdRef.current);
      if (!preset || !track || track.instrument !== 'drums') return;

      const generatedNotes: MidiNote[] = [];
      for (let bar = 0; bar < projectRef.current.bars; bar++) {
        const barStart = bar * preset.beatsPerBar;
        for (const hit of preset.hits) {
          generatedNotes.push({
            id: uid('drum'),
            pitch: hit.pitch,
            startBeat: barStart + hit.step * 0.25,
            durationBeats: 0.25,
            velocity: hit.velocity,
          });
        }
      }

      setProject((prev) => ({
        ...prev,
        beatsPerBar: preset.beatsPerBar,
        beatUnit: preset.beatUnit,
        updatedAt: new Date().toISOString(),
        tracks: prev.tracks.map((t) =>
          t.id === track.id ? { ...t, notes: generatedNotes } : t
        ),
      }));
      notify(`تم تطبيق إيقاع "${preset.name}" على كل المازورات`);
    },
    [notify]
  );

  // Step-by-step navigation helpers
  const handleStepBack = useCallback(() => {
    setStepCursorBeat((prev) => Math.max(0, prev - stepNoteLengthRef.current));
  }, []);

  const handleInsertRest = useCallback(() => {
    const bpb = Math.max(1, projectRef.current.beatsPerBar);
    const maxBeats = projectRef.current.bars * bpb;
    setStepCursorBeat((prev) => {
      const next = prev + stepNoteLengthRef.current;
      return next >= maxBeats ? 0 : next;
    });
  }, []);

  // Live Keyboard / Piano Note On/Off + Step Entry + Real-Time MIDI Recording
  const handleLiveNoteOn = useCallback(
    (pitch: number) => {
      const track =
        projectRef.current.tracks.find((t) => t.id === selectedTrackIdRef.current) ||
        projectRef.current.tracks.find((t) => t.kind === 'instrument');
      if (!track || track.kind !== 'instrument') return;

      audioEngine.noteOn(track, pitch, 0.86).catch(() => {});
      setPressedPitches((prev) => (prev.includes(pitch) ? prev : [...prev, pitch]));

      const bpb = Math.max(1, projectRef.current.beatsPerBar);
      const maxBeats = projectRef.current.bars * bpb;

      // Mode A: Sequential Step-by-Step Entry Mode (highest priority when active)
      if (stepEntryModeRef.current) {
        const cursor = stepCursorBeatRef.current;
        const dur = track.instrument === 'drums' ? 0.25 : stepNoteLengthRef.current;
        const safeStart = Math.max(0, Math.min(maxBeats - 0.25, cursor));
        handleAddNote(track.id, pitch, safeStart, dur, 0.86);

        const nextCursor = safeStart + stepNoteLengthRef.current;
        if (nextCursor >= maxBeats) {
          if (projectRef.current.bars < 16) {
            setProject((p) => ({ ...p, bars: Math.min(16, p.bars + 1) }));
            setStepCursorBeat(nextCursor);
          } else {
            setStepCursorBeat(0);
          }
        } else {
          setStepCursorBeat(nextCursor);
        }
        return;
      }

      // Mode B: Real-Time MIDI Recording while playing
      if (isRecordingNotesRef.current) {
        const snap = projectRef.current.snap;
        const rawBeat = audioEngine.getCurrentBeat();
        const quantized = Math.max(
          0,
          Math.min(maxBeats - snap, Math.round(rawBeat / snap) * snap)
        );
        activeKeyDownNotesRef.current.set(pitch, {
          trackId: track.id,
          startBeat: quantized,
          startMs: performance.now(),
        });

        if (track.instrument === 'drums') {
          handleAddNote(track.id, pitch, quantized, 0.25, 0.88);
          activeKeyDownNotesRef.current.delete(pitch);
        }
      }
    },
    [handleAddNote]
  );

  const handleLiveNoteOff = useCallback(
    (pitch: number) => {
      const trackId = selectedTrackIdRef.current;
      audioEngine.noteOff(trackId, pitch);
      setPressedPitches((prev) => prev.filter((p) => p !== pitch));

      const rec = activeKeyDownNotesRef.current.get(pitch);
      if (rec) {
        activeKeyDownNotesRef.current.delete(pitch);
        const snap = projectRef.current.snap;
        const maxBeats = projectRef.current.bars * Math.max(1, projectRef.current.beatsPerBar);
        const heldSec = (performance.now() - rec.startMs) / 1000;
        const heldBeats = heldSec * (projectRef.current.bpm / 60);
        const durBeats = Math.max(
          snap,
          Math.min(maxBeats - rec.startBeat, Math.round(heldBeats / snap) * snap || snap)
        );
        handleAddNote(rec.trackId, pitch, rec.startBeat, durBeats, 0.84);
      }
    },
    [handleAddNote]
  );

  const handlePreviewPitch = useCallback((pitch: number) => {
    const track = projectRef.current.tracks.find((t) => t.id === selectedTrackIdRef.current);
    if (!track || track.kind !== 'instrument') return;
    audioEngine.noteOn(track, pitch, 0.8).catch(() => {});
    window.setTimeout(() => audioEngine.noteOff(track.id, pitch), track.instrument === 'drums' ? 220 : 320);
  }, []);

  // Global Computer Keyboard shortcuts & Playing
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        handleStop();
        return;
      }
      if (e.repeat || pressedKeysCodesRef.current.has(e.code)) return;

      const track = projectRef.current.tracks.find((t) => t.id === selectedTrackIdRef.current);
      if (!track || track.kind !== 'instrument') return;

      if (track.instrument === 'drums') {
        const drumPitch = DRUM_CODE_MAP[e.code] ?? DRUM_KEY_MAP[e.key.toLowerCase()];
        if (drumPitch !== undefined) {
          pressedKeysCodesRef.current.add(e.code);
          handleLiveNoteOn(drumPitch);
        }
        return;
      }

      const offset = KEY_CODE_OFFSET_MAP.get(e.code);
      if (offset !== undefined) {
        const midi = (baseOctaveRef.current + 1) * 12 + offset;
        if (midi <= 108) {
          pressedKeysCodesRef.current.add(e.code);
          handleLiveNoteOn(midi);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!pressedKeysCodesRef.current.has(e.code)) return;
      pressedKeysCodesRef.current.delete(e.code);

      const track = projectRef.current.tracks.find((t) => t.id === selectedTrackIdRef.current);
      if (!track || track.kind !== 'instrument') return;

      if (track.instrument === 'drums') {
        const drumPitch = DRUM_CODE_MAP[e.code] ?? DRUM_KEY_MAP[e.key.toLowerCase()];
        if (drumPitch !== undefined) handleLiveNoteOff(drumPitch);
        return;
      }

      const offset = KEY_CODE_OFFSET_MAP.get(e.code);
      if (offset !== undefined) {
        const midi = (baseOctaveRef.current + 1) * 12 + offset;
        handleLiveNoteOff(midi);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handlePlayPause, handleStop, handleLiveNoteOn, handleLiveNoteOff]);

  // Audio Recording from Microphone
  const handleStopMicRecord = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setIsRecordingAudio(false);
  }, []);

  const handleStartMicRecord = useCallback(
    async (trackId: string) => {
      setMicError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const msg = 'متصفحك لا يدعم تسجيل الصوت من الميكروفون أو الصفحة غير آمنة (HTTPS).';
        setMicError(msg);
        notify(msg);
        return;
      }

      try {
        await audioEngine.ensureContext();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        recChunksRef.current = [];
        recStartBeatRef.current = audioEngine.getCurrentBeat();

        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          try {
            const mimeType = recorder.mimeType || 'audio/webm';
            const blob = new Blob(recChunksRef.current, { type: mimeType });
            if (blob.size === 0) return;

            const audioBuffer = await audioEngine.decodeAudioFromBlob(blob);
            const clipId = uid('clip');
            audioEngine.setAudioBuffer(clipId, audioBuffer);
            const peaks = extractWaveformPeaks(audioBuffer, 120);

            let dataUrl: string | undefined;
            if (blob.size <= 1.8 * 1024 * 1024) {
              dataUrl = await blobToDataUrl(blob);
            }

            const newClip: AudioClip = {
              id: clipId,
              name: `تسجيل ميكروفون ${new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`,
              startBeat: Math.round(recStartBeatRef.current * 4) / 4,
              durationSec: audioBuffer.duration,
              peaks,
              dataUrl,
              mimeType,
            };

            setProject((prev) => ({
              ...prev,
              tracks: prev.tracks.map((t) =>
                t.id === trackId ? { ...t, audioClips: [...t.audioClips, newClip] } : t
              ),
            }));
            notify('تمت إضافة التسجيل الصوتي إلى المسار');
          } catch {
            const msg = 'تعذّر معالجة الصوت المسجّل. حاول التسجيل مرة أخرى.';
            setMicError(msg);
            notify(msg);
          } finally {
            setRecordingTrackId(null);
            setRecordingSeconds(0);
          }
        };

        recorder.start();
        setRecordingTrackId(trackId);
        setRecordingSeconds(0);
        setIsRecordingAudio(true);

        const startedAt = performance.now();
        recTimerRef.current = window.setInterval(() => {
          setRecordingSeconds((performance.now() - startedAt) / 1000);
        }, 100);
      } catch (err) {
        const name = (err as { name?: string })?.name;
        const msg =
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'تم رفض إذن الميكروفون. يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح.'
            : name === 'NotFoundError'
              ? 'لم يتم العثور على ميكروفون متصل بجهازك.'
              : 'تعذّر تشغيل الميكروفون. تأكد من توصيله والسماح بالوصول إليه.';
        setMicError(msg);
        notify(msg);
        setIsRecordingAudio(false);
        setRecordingTrackId(null);
      }
    },
    [notify]
  );

  // Import Audio File
  const handleImportAudioFile = useCallback(
    async (trackId: string, file: File) => {
      setMicError(null);
      try {
        const audioBuffer = await audioEngine.decodeAudioFromBlob(file);
        const clipId = uid('clip');
        audioEngine.setAudioBuffer(clipId, audioBuffer);
        const peaks = extractWaveformPeaks(audioBuffer, 120);

        let dataUrl: string | undefined;
        if (file.size <= 1.8 * 1024 * 1024) {
          dataUrl = await blobToDataUrl(file);
        }

        const newClip: AudioClip = {
          id: clipId,
          name: file.name.replace(/\.[^.]+$/, ''),
          startBeat: Math.round(audioEngine.getCurrentBeat() * 4) / 4,
          durationSec: audioBuffer.duration,
          peaks,
          dataUrl,
          mimeType: file.type,
        };

        setProject((prev) => ({
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === trackId ? { ...t, audioClips: [...t.audioClips, newClip] } : t
          ),
        }));
        notify(`تم استيراد "${newClip.name}" بنجاح`);
      } catch {
        const msg = 'تعذّر قراءة الملف الصوتي. تأكد من أنه بصيغة MP3 أو WAV أو OGG صالحة.';
        setMicError(msg);
        notify(msg);
      }
    },
    [notify]
  );

  const handleDeleteAudioClip = useCallback(
    (trackId: string, clipId: string) => {
      audioEngine.removeAudioBuffer(clipId);
      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === trackId
            ? { ...t, audioClips: t.audioClips.filter((c) => c.id !== clipId) }
            : t
        ),
      }));
      notify('تم حذف المقطع الصوتي');
    },
    [notify]
  );

  const handleMoveAudioClip = useCallback(
    (trackId: string, clipId: string, newStartBeat: number) => {
      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === trackId
            ? {
                ...t,
                audioClips: t.audioClips.map((c) =>
                  c.id === clipId ? { ...c, startBeat: newStartBeat } : c
                ),
              }
            : t
        ),
      }));
    },
    []
  );

  // Bounce / Merge all active tracks into a new Audio Track inside the project
  const handleBounceToAudioTrack = useCallback(async () => {
    setIsBouncing(true);
    notify('جارٍ دمج كل الأصوات في مسار صوتي واحد...');
    try {
      const renderedBuffer = await renderProjectToAudioBuffer(
        projectRef.current,
        audioEngine.getAudioBuffers(),
        true
      );
      const clipId = uid('mix');
      audioEngine.setAudioBuffer(clipId, renderedBuffer);
      const peaks = extractWaveformPeaks(renderedBuffer, 140);

      let dataUrl: string | undefined;
      const wavBlob = encodeAudioBufferToWav(renderedBuffer);
      if (wavBlob.size <= 2.2 * 1024 * 1024) {
        dataUrl = await blobToDataUrl(wavBlob);
      }

      const mixCount = projectRef.current.tracks.filter((t) => t.name.startsWith('مكس مدمج')).length + 1;
      const newClip: AudioClip = {
        id: clipId,
        name: `مكس مدمج ${mixCount}`,
        startBeat: 0,
        durationSec: renderedBuffer.duration,
        peaks,
        dataUrl,
        mimeType: 'audio/wav',
      };

      const newTrack: Track = {
        id: uid('trk'),
        name: `مكس مدمج ${mixCount}`,
        kind: 'audio',
        instrument: 'piano',
        color: '#22D3EE',
        volume: 0.9,
        pan: 0,
        cutoff: 17000,
        reverb: 0,
        delay: 0,
        muted: false,
        solo: false,
        notes: [],
        audioClips: [newClip],
      };

      setProject((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        tracks: [...prev.tracks, newTrack],
      }));
      setSelectedTrackId(newTrack.id);
      setWorkspacePanel('editor');
      notify(`تم دمج المسارات في "${newTrack.name}"`);
    } catch {
      notify('تعذّر دمج المسارات الصوتية.');
    } finally {
      setIsBouncing(false);
    }
  }, [notify]);

  // Project Management & Export
  const handleLoadDemo = useCallback(() => {
    handleStop();
    const demo = createDemoProject();
    setProject(demo);
    setStepCursorBeat(0);
    setSelectedTrackId(demo.tracks.find((t) => t.instrument === 'oud')?.id || demo.tracks[0].id);
    notify('تم تحميل المشروع التجريبي (موسيقى الشرق — حجاز)');
  }, [handleStop, notify]);

  const handleNewProject = useCallback(() => {
    handleStop();
    const empty = createEmptyProject();
    setProject(empty);
    setStepCursorBeat(0);
    setSelectedTrackId(empty.tracks[0].id);
    notify('تم إنشاء مشروع فارغ جديد');
  }, [handleStop, notify]);

  const handleSaveLocal = useCallback(() => {
    const ok = saveProjectToLocalStorage(projectRef.current);
    notify(
      ok
        ? 'تم حفظ المشروع محلياً في المتصفح'
        : 'تم حفظ التوزيع (بعض الملفات الصوتية الكبيرة تُحفظ في الجلسة أو JSON فقط)'
    );
  }, [notify]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(projectRef.current, null, 2)], {
      type: 'application/json',
    });
    const safeName = projectRef.current.name.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'nagham_project';
    downloadBlob(blob, `${safeName}.json`);
    notify('تم تصدير ملف المشروع بصيغة JSON');
  }, [notify]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as DawProject;
        if (!parsed || !Array.isArray(parsed.tracks) || parsed.tracks.length === 0) {
          throw new Error('Invalid project JSON');
        }
        handleStop();
        setProject({
          ...parsed,
          beatsPerBar: parsed.beatsPerBar || 4,
          beatUnit: parsed.beatUnit === 8 ? 8 : 4,
        });
        setStepCursorBeat(0);
        setSelectedTrackId(parsed.tracks[0].id);
        await hydrateAudioClips(parsed);
        notify(`تم استيراد المشروع "${parsed.name}"`);
      } catch {
        notify('ملف JSON غير صالح أو تالف');
      }
    },
    [handleStop, hydrateAudioClips, notify]
  );

  const handleExportWav = useCallback(async () => {
    setIsExportingWav(true);
    notify('جارٍ تجهيز وتصدير ملف WAV بجودة 44.1kHz...');
    try {
      const wavBlob = await renderProjectToWav(projectRef.current, audioEngine.getAudioBuffers());
      const safeName = projectRef.current.name.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'nagham_mix';
      downloadBlob(wavBlob, `${safeName}.wav`);
      notify('تم تصدير الملف الصوتي WAV بنجاح!');
    } catch {
      notify('حدث خطأ أثناء تصدير ملف WAV.');
    } finally {
      setIsExportingWav(false);
    }
  }, [notify]);

  const selectedActivePlaybackPitches = selectedTrack
    ? activePitchesByTrack[selectedTrack.id] || []
    : [];

  return (
    <div className="h-dvh w-full flex flex-col bg-[#0D1015] text-zinc-100 overflow-hidden">
      {/* Top Transport Bar */}
      <TransportBar
        project={project}
        transport={transport}
        workspacePanel={workspacePanel}
        currentBeat={currentBeat}
        isRecordingNotes={isRecordingNotes}
        stepEntryMode={stepEntryMode}
        isExportingWav={isExportingWav}
        isBouncing={isBouncing}
        onProjectNameChange={(name) => setProject((prev) => ({ ...prev, name }))}
        onWorkspacePanelChange={setWorkspacePanel}
        onPlayPause={handlePlayPause}
        onStop={handleStop}
        onToggleRecordNotes={() => {
          setIsRecordingNotes((v) => {
            const next = !v;
            if (next) setStepEntryMode(false);
            notify(
              next
                ? 'تم تفعيل وضع التسجيل الحي — اضغط تشغيل واعزف'
                : 'تم إيقاف وضع التسجيل الحي'
            );
            return next;
          });
        }}
        onToggleStepEntry={() => {
          setStepEntryMode((v) => {
            const next = !v;
            if (next) setIsRecordingNotes(false);
            notify(
              next
                ? 'تم تفعيل الإضافة المتتالية — كل نوتة تُضاف وتتحرك تلقائياً'
                : 'تم إيقاف وضع الإضافة المتتالية'
            );
            return next;
          });
        }}
        onToggleLoop={() => setProject((prev) => ({ ...prev, loop: !prev.loop }))}
        onToggleMetronome={() => setProject((prev) => ({ ...prev, metronome: !prev.metronome }))}
        onBpmChange={(bpm) => setProject((prev) => ({ ...prev, bpm }))}
        onBarsChange={handleBarsChange}
        onTimeSignatureChange={handleTimeSignatureChange}
        onMasterVolumeChange={(masterVolume) => setProject((prev) => ({ ...prev, masterVolume }))}
        onLoadDemo={handleLoadDemo}
        onNewProject={handleNewProject}
        onSaveLocal={handleSaveLocal}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onBounceToAudioTrack={handleBounceToAudioTrack}
        onExportWav={handleExportWav}
      />

      {/* Multi-Track Arrangement Lanes */}
      <TrackList
        tracks={project.tracks}
        selectedTrackId={selectedTrack?.id || ''}
        bars={project.bars}
        beatsPerBar={project.beatsPerBar}
        bpm={project.bpm}
        currentBeat={currentBeat}
        isRecordingAudio={isRecordingAudio}
        recordingTrackId={recordingTrackId}
        recordingSeconds={recordingSeconds}
        isBouncing={isBouncing}
        onSelectTrack={(id) => {
          setSelectedTrackId(id);
          setMicError(null);
        }}
        onAddInstrumentTrack={handleAddInstrumentTrack}
        onAddAudioTrack={handleAddAudioTrack}
        onBounceToAudioTrack={handleBounceToAudioTrack}
        onUpdateTrack={handleUpdateTrack}
        onDeleteTrack={handleDeleteTrack}
        onSeekBeat={handleSeekBeat}
        onStartMicRecord={handleStartMicRecord}
        onStopMicRecord={handleStopMicRecord}
        onImportAudioFile={handleImportAudioFile}
        onDeleteAudioClip={handleDeleteAudioClip}
        onMoveAudioClip={handleMoveAudioClip}
      />

      {/* Workspace Body: Editor (Inspector + PianoRoll/AudioPanel) OR Dedicated Mixer Console */}
      {workspacePanel === 'mixer' ? (
        <MixerConsole
          tracks={project.tracks}
          selectedTrackId={selectedTrack?.id || ''}
          masterVolume={project.masterVolume}
          isBouncing={isBouncing}
          isExportingWav={isExportingWav}
          onSelectTrack={setSelectedTrackId}
          onUpdateTrack={handleUpdateTrack}
          onMasterVolumeChange={(masterVolume) => setProject((prev) => ({ ...prev, masterVolume }))}
          onBounceToAudioTrack={handleBounceToAudioTrack}
          onExportWav={handleExportWav}
        />
      ) : (
        <>
          <ChannelInspector
            track={selectedTrack}
            snap={project.snap}
            onSnapChange={(snap) => setProject((prev) => ({ ...prev, snap }))}
            onUpdateTrack={handleUpdateTrack}
            onStretchTrackNotes={handleStretchTrackNotes}
            onDuplicateLastBar={handleDuplicateLastBar}
            onClearTrackNotes={handleClearTrackNotes}
          />

          <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {selectedTrack?.kind === 'audio' ? (
              <AudioTrackPanel
                track={selectedTrack}
                isRecordingAudio={isRecordingAudio}
                recordingTrackId={recordingTrackId}
                recordingSeconds={recordingSeconds}
                micError={micError}
                onStartMicRecord={handleStartMicRecord}
                onStopMicRecord={handleStopMicRecord}
                onImportAudioFile={handleImportAudioFile}
                onDeleteAudioClip={handleDeleteAudioClip}
              />
            ) : selectedTrack ? (
              <PianoRoll
                track={selectedTrack}
                bars={project.bars}
                beatsPerBar={project.beatsPerBar}
                snap={project.snap}
                currentBeat={currentBeat}
                stepEntryMode={stepEntryMode}
                stepCursorBeat={stepCursorBeat}
                activePitches={[...new Set([...selectedActivePlaybackPitches, ...pressedPitches])]}
                onAddNote={handleAddNote}
                onUpdateNote={handleUpdateNote}
                onDeleteNote={handleDeleteNote}
                onPreviewPitch={handlePreviewPitch}
                onSeekBeat={handleSeekBeat}
                onSetStepCursor={setStepCursorBeat}
                onApplyRhythmPreset={handleApplyRhythmPreset}
              />
            ) : null}
          </main>
        </>
      )}

      {/* Bottom Interactive Piano Keyboard / 10-Piece Drum Pads */}
      <InteractiveKeyboard
        activeTrack={selectedTrack}
        beatsPerBar={project.beatsPerBar}
        baseOctave={baseOctave}
        collapsed={keyboardCollapsed}
        pressedPitches={pressedPitches}
        playbackActivePitches={selectedActivePlaybackPitches}
        isRecordingNotes={isRecordingNotes}
        stepEntryMode={stepEntryMode}
        stepCursorBeat={stepCursorBeat}
        stepNoteLength={stepNoteLength}
        onOctaveChange={setBaseOctave}
        onToggleCollapse={() => setKeyboardCollapsed((v) => !v)}
        onToggleStepEntry={() => {
          setStepEntryMode((v) => {
            const next = !v;
            if (next) setIsRecordingNotes(false);
            return next;
          });
        }}
        onStepNoteLengthChange={setStepNoteLength}
        onStepBack={handleStepBack}
        onInsertRest={handleInsertRest}
        onAppendBar={handleAppendBar}
        onNoteOn={handleLiveNoteOn}
        onNoteOff={handleLiveNoteOff}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-44 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#1C212C] border border-amber-500/40 text-zinc-100 text-xs font-medium shadow-2xl animate-toast whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
