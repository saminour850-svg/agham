export type InstrumentType =
  | 'piano'
  | 'epiano'
  | 'guitar-acoustic'
  | 'guitar-electric'
  | 'oud'
  | 'violin'
  | 'pizzicato'
  | 'flute'
  | 'brass'
  | 'sax'
  | 'bass'
  | 'synth'
  | 'drums';

export type InstrumentCategory = 'keys' | 'strings' | 'wind' | 'bass-synth' | 'rhythm';

export type TrackKind = 'instrument' | 'audio';

export interface MidiNote {
  id: string;
  pitch: number; // MIDI note number (e.g. 60 = C4) or drum pitch
  startBeat: number; // 0-based beat position
  durationBeats: number; // length in beats
  velocity: number; // 0..1
}

export interface AudioClip {
  id: string;
  name: string;
  startBeat: number;
  durationSec: number;
  peaks: number[]; // Normalized 0..1 waveform peaks
  dataUrl?: string; // Optional base64 data URL for local persistence / JSON export
  mimeType?: string;
}

export interface Track {
  id: string;
  name: string;
  kind: TrackKind;
  instrument: InstrumentType;
  color: string;
  volume: number; // 0..1
  pan: number; // -1..1
  cutoff: number; // 200..18000 Hz
  reverb: number; // 0..1
  delay: number; // 0..1
  muted: boolean;
  solo: boolean;
  notes: MidiNote[];
  audioClips: AudioClip[];
}

export interface DawProject {
  id: string;
  name: string;
  bpm: number;
  bars: number; // 1..16
  beatsPerBar: number; // 2, 3, 4, 5, 6, 7 (Time Signature numerator)
  beatUnit: 4 | 8; // 4 = quarter (4/4, 3/4), 8 = eighth (6/8, 7/8)
  masterVolume: number; // 0..1
  snap: 0.25 | 0.5 | 1; // 1/16, 1/8, 1/4 beat
  metronome: boolean;
  loop: boolean;
  tracks: Track[];
  updatedAt: string;
}

export type TransportState = 'stopped' | 'playing' | 'paused';

export type WorkspacePanel = 'editor' | 'mixer';

export interface DrumRow {
  pitch: number;
  label: string;
  arabicLabel: string;
  group: 'western' | 'eastern';
  keyHint: string;
  color: string;
}

export interface InstrumentMeta {
  type: InstrumentType;
  category: InstrumentCategory;
  label: string;
  englishLabel: string;
  description: string;
  defaultColor: string;
  defaultCutoff: number;
  defaultReverb: number;
  defaultDelay: number;
}

export interface RhythmPreset {
  id: string;
  name: string;
  beatsPerBar: number;
  beatUnit: 4 | 8;
  hits: Array<{ pitch: number; step: number; velocity: number }>; // step in 16th notes relative to 1 bar
}
