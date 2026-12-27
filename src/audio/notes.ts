import {
  DrumRow,
  InstrumentCategory,
  InstrumentMeta,
  InstrumentType,
  RhythmPreset,
} from '../types/daw';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  return `${name}${octave}`;
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

// 10-Piece Western + Eastern/Arabic Percussion Kit
export const DRUM_ROWS: DrumRow[] = [
  { pitch: 35, label: 'Dum', arabicLabel: 'دُم (طبلة)', group: 'eastern', keyHint: '1', color: '#F59E0B' },
  { pitch: 40, label: 'Tak', arabicLabel: 'تَك (طبلة)', group: 'eastern', keyHint: '2', color: '#FB923C' },
  { pitch: 41, label: 'Ka', arabicLabel: 'كَا (طبلة)', group: 'eastern', keyHint: '3', color: '#FACC15' },
  { pitch: 44, label: 'Riq', arabicLabel: 'رقّ / شيكر', group: 'eastern', keyHint: '4', color: '#34D399' },
  { pitch: 36, label: 'Kick', arabicLabel: 'كيك', group: 'western', keyHint: 'A', color: '#F97316' },
  { pitch: 38, label: 'Snare', arabicLabel: 'سنير', group: 'western', keyHint: 'S', color: '#EF4444' },
  { pitch: 39, label: 'Clap', arabicLabel: 'تصفيق', group: 'western', keyHint: 'D', color: '#EC4899' },
  { pitch: 42, label: 'Closed HH', arabicLabel: 'هاي هات مغلق', group: 'western', keyHint: 'F', color: '#06B6D4' },
  { pitch: 46, label: 'Open HH', arabicLabel: 'هاي هات مفتوح', group: 'western', keyHint: 'G', color: '#38BDF8' },
  { pitch: 45, label: 'Tom', arabicLabel: 'توم', group: 'western', keyHint: 'H', color: '#A78BFA' },
];

export const DRUM_KEY_MAP: Record<string, number> = {
  '1': 35,
  '2': 40,
  '3': 41,
  '4': 44,
  a: 36,
  s: 38,
  d: 39,
  f: 42,
  g: 46,
  h: 45,
};

export const RHYTHM_PRESETS: RhythmPreset[] = [
  {
    id: 'maqsum',
    name: 'مقسوم (4/4)',
    beatsPerBar: 4,
    beatUnit: 4,
    hits: [
      { pitch: 35, step: 0, velocity: 0.96 }, // DUM
      { pitch: 40, step: 2, velocity: 0.85 }, // TAK
      { pitch: 41, step: 4, velocity: 0.55 }, // ka
      { pitch: 35, step: 6, velocity: 0.92 }, // DUM
      { pitch: 41, step: 8, velocity: 0.52 }, // ka
      { pitch: 40, step: 10, velocity: 0.86 }, // TAK
      { pitch: 41, step: 12, velocity: 0.48 }, // ka
      { pitch: 44, step: 0, velocity: 0.52 },
      { pitch: 44, step: 4, velocity: 0.48 },
      { pitch: 44, step: 8, velocity: 0.55 },
      { pitch: 44, step: 12, velocity: 0.5 },
      { pitch: 36, step: 0, velocity: 0.55 },
      { pitch: 36, step: 6, velocity: 0.48 },
    ],
  },
  {
    id: 'saidi',
    name: 'صعيدي (4/4)',
    beatsPerBar: 4,
    beatUnit: 4,
    hits: [
      { pitch: 35, step: 0, velocity: 0.96 }, // DUM
      { pitch: 40, step: 2, velocity: 0.84 }, // TAK
      { pitch: 35, step: 6, velocity: 0.95 }, // DUM
      { pitch: 35, step: 8, velocity: 0.95 }, // DUM
      { pitch: 40, step: 12, velocity: 0.88 }, // TAK
      { pitch: 41, step: 14, velocity: 0.58 }, // ka
      { pitch: 44, step: 0, velocity: 0.48 },
      { pitch: 44, step: 4, velocity: 0.45 },
      { pitch: 44, step: 8, velocity: 0.52 },
      { pitch: 44, step: 12, velocity: 0.48 },
    ],
  },
  {
    id: 'malfuf',
    name: 'ملفوف سريع (2/4)',
    beatsPerBar: 2,
    beatUnit: 4,
    hits: [
      { pitch: 35, step: 0, velocity: 0.96 },
      { pitch: 40, step: 3, velocity: 0.84 },
      { pitch: 40, step: 6, velocity: 0.82 },
      { pitch: 44, step: 0, velocity: 0.5 },
      { pitch: 44, step: 2, velocity: 0.42 },
      { pitch: 44, step: 4, velocity: 0.52 },
      { pitch: 44, step: 6, velocity: 0.45 },
    ],
  },
  {
    id: 'pop',
    name: 'Pop / Chill (4/4)',
    beatsPerBar: 4,
    beatUnit: 4,
    hits: [
      { pitch: 36, step: 0, velocity: 0.96 },
      { pitch: 36, step: 7, velocity: 0.72 },
      { pitch: 36, step: 10, velocity: 0.9 },
      { pitch: 38, step: 4, velocity: 0.88 },
      { pitch: 39, step: 4, velocity: 0.56 },
      { pitch: 38, step: 12, velocity: 0.88 },
      { pitch: 39, step: 12, velocity: 0.58 },
      { pitch: 42, step: 0, velocity: 0.62 },
      { pitch: 42, step: 2, velocity: 0.44 },
      { pitch: 42, step: 4, velocity: 0.6 },
      { pitch: 42, step: 6, velocity: 0.44 },
      { pitch: 42, step: 8, velocity: 0.62 },
      { pitch: 42, step: 10, velocity: 0.45 },
      { pitch: 42, step: 12, velocity: 0.6 },
      { pitch: 46, step: 14, velocity: 0.56 },
    ],
  },
  {
    id: 'waltz',
    name: 'فالس (3/4)',
    beatsPerBar: 3,
    beatUnit: 4,
    hits: [
      { pitch: 35, step: 0, velocity: 0.94 },
      { pitch: 36, step: 0, velocity: 0.55 },
      { pitch: 40, step: 4, velocity: 0.76 },
      { pitch: 44, step: 4, velocity: 0.52 },
      { pitch: 40, step: 8, velocity: 0.76 },
      { pitch: 44, step: 8, velocity: 0.52 },
    ],
  },
  {
    id: 'six-eight',
    name: 'إيقاع 6/8',
    beatsPerBar: 6,
    beatUnit: 8,
    hits: [
      { pitch: 35, step: 0, velocity: 0.96 },
      { pitch: 41, step: 4, velocity: 0.54 },
      { pitch: 40, step: 8, velocity: 0.84 },
      { pitch: 35, step: 12, velocity: 0.88 },
      { pitch: 40, step: 16, velocity: 0.82 },
      { pitch: 41, step: 20, velocity: 0.56 },
      { pitch: 44, step: 0, velocity: 0.55 },
      { pitch: 44, step: 6, velocity: 0.46 },
      { pitch: 44, step: 12, velocity: 0.56 },
      { pitch: 44, step: 18, velocity: 0.46 },
    ],
  },
];

export const KEYBOARD_NOTE_MAP: Array<{ key: string; code: string; offset: number; label: string }> = [
  { key: 'z', code: 'KeyZ', offset: 0, label: 'Z' },
  { key: 's', code: 'KeyS', offset: 1, label: 'S' },
  { key: 'x', code: 'KeyX', offset: 2, label: 'X' },
  { key: 'd', code: 'KeyD', offset: 3, label: 'D' },
  { key: 'c', code: 'KeyC', offset: 4, label: 'C' },
  { key: 'v', code: 'KeyV', offset: 5, label: 'V' },
  { key: 'g', code: 'KeyG', offset: 6, label: 'G' },
  { key: 'b', code: 'KeyB', offset: 7, label: 'B' },
  { key: 'h', code: 'KeyH', offset: 8, label: 'H' },
  { key: 'n', code: 'KeyN', offset: 9, label: 'N' },
  { key: 'j', code: 'KeyJ', offset: 10, label: 'J' },
  { key: 'm', code: 'KeyM', offset: 11, label: 'M' },
  { key: 'q', code: 'KeyQ', offset: 12, label: 'Q' },
  { key: '2', code: 'Digit2', offset: 13, label: '2' },
  { key: 'w', code: 'KeyW', offset: 14, label: 'W' },
  { key: '3', code: 'Digit3', offset: 15, label: '3' },
  { key: 'e', code: 'KeyE', offset: 16, label: 'E' },
  { key: 'r', code: 'KeyR', offset: 17, label: 'R' },
  { key: '5', code: 'Digit5', offset: 18, label: '5' },
  { key: 't', code: 'KeyT', offset: 19, label: 'T' },
  { key: '6', code: 'Digit6', offset: 20, label: '6' },
  { key: 'y', code: 'KeyY', offset: 21, label: 'Y' },
  { key: '7', code: 'Digit7', offset: 22, label: '7' },
  { key: 'u', code: 'KeyU', offset: 23, label: 'U' },
  { key: 'i', code: 'KeyI', offset: 24, label: 'I' },
  { key: '9', code: 'Digit9', offset: 25, label: '9' },
  { key: 'o', code: 'KeyO', offset: 26, label: 'O' },
  { key: '0', code: 'Digit0', offset: 27, label: '0' },
  { key: 'p', code: 'KeyP', offset: 28, label: 'P' },
];

export const INSTRUMENT_CATEGORIES: Array<{ id: InstrumentCategory; label: string }> = [
  { id: 'keys', label: 'البيانو' },
  { id: 'strings', label: 'العود والوتريات' },
  { id: 'wind', label: 'آلات النفخ' },
  { id: 'bass-synth', label: 'باس وسنث' },
  { id: 'rhythm', label: 'الإيقاعات' },
];

export const INSTRUMENTS_META: Record<InstrumentType, InstrumentMeta> = {
  piano: {
    type: 'piano',
    category: 'keys',
    label: 'بيانو جراند',
    englishLabel: 'Grand Piano',
    description: 'بيانو أكوستيك دافئ بغنى توافقي ولمسة مطرقة واضحة',
    defaultColor: '#38BDF8',
    defaultCutoff: 7800,
    defaultReverb: 0.28,
    defaultDelay: 0.1,
  },
  epiano: {
    type: 'epiano',
    category: 'keys',
    label: 'بيانو كهربائي',
    englishLabel: 'Electric Piano',
    description: 'نبرة Rhodes ناعمة مع لمعة رنين خفيفة ودفء كلاسيكي',
    defaultColor: '#60A5FA',
    defaultCutoff: 5200,
    defaultReverb: 0.3,
    defaultDelay: 0.18,
  },
  oud: {
    type: 'oud',
    category: 'strings',
    label: 'العود الشرقي',
    englishLabel: 'Arabic Oud',
    description: 'نبرة خشبية شرقية دافئة مع أوتار مزدوجة وانزلاق خفيف Vibrato',
    defaultColor: '#D97706',
    defaultCutoff: 4200,
    defaultReverb: 0.32,
    defaultDelay: 0.14,
  },
  'guitar-acoustic': {
    type: 'guitar-acoustic',
    category: 'strings',
    label: 'جيتار أكوستيك',
    englishLabel: 'Acoustic Guitar',
    description: 'نقر أوتار نايلون/ستيل دافئ مع رنين جسم خشبي طبيعي',
    defaultColor: '#F59E0B',
    defaultCutoff: 5400,
    defaultReverb: 0.24,
    defaultDelay: 0.1,
  },
  'guitar-electric': {
    type: 'guitar-electric',
    category: 'strings',
    label: 'جيتار كهربائي',
    englishLabel: 'Clean Electric',
    description: 'نبرة نظيفة لامعة مع اتساع كورس لطيف ومناسبة للـ Pluck والكوردات',
    defaultColor: '#FB923C',
    defaultCutoff: 6400,
    defaultReverb: 0.3,
    defaultDelay: 0.28,
  },
  violin: {
    type: 'violin',
    category: 'strings',
    label: 'كمنجات (قوس)',
    englishLabel: 'Violin / Strings',
    description: 'قوس ناعم متصاعد مع Vibrato تعبيري وتناغم دافئ',
    defaultColor: '#FB7185',
    defaultCutoff: 3800,
    defaultReverb: 0.48,
    defaultDelay: 0.14,
  },
  pizzicato: {
    type: 'pizzicato',
    category: 'strings',
    label: 'كمنجات نقر',
    englishLabel: 'Pizzicato',
    description: 'نقر وتري سريع وحاد لإضافة حركة أوركسترالية حيوية',
    defaultColor: '#F43F5E',
    defaultCutoff: 5000,
    defaultReverb: 0.34,
    defaultDelay: 0.16,
  },
  flute: {
    type: 'flute',
    category: 'wind',
    label: 'ناي / فلوت',
    englishLabel: 'Flute / Nay',
    description: 'صوت نفَسي شرقي دافئ مع همس هواء لطيف وVibrato',
    defaultColor: '#2DD4BF',
    defaultCutoff: 4400,
    defaultReverb: 0.46,
    defaultDelay: 0.22,
  },
  brass: {
    type: 'brass',
    category: 'wind',
    label: 'نحاسيات',
    englishLabel: 'Brass',
    description: 'تصاعد نحاسي فخم مناسب للجمل البطولية والكوردات القوية',
    defaultColor: '#EAB308',
    defaultCutoff: 4600,
    defaultReverb: 0.32,
    defaultDelay: 0.12,
  },
  sax: {
    type: 'sax',
    category: 'wind',
    label: 'ساكسفون',
    englishLabel: 'Saxophone',
    description: 'نبرة ريشة دافئة وتعبيرية مناسبة للصولوهات والجاز الشرقي',
    defaultColor: '#C084FC',
    defaultCutoff: 3400,
    defaultReverb: 0.38,
    defaultDelay: 0.2,
  },
  bass: {
    type: 'bass',
    category: 'bass-synth',
    label: 'باس عميق',
    englishLabel: 'Analog Bass',
    description: 'باس أنالوج متين مع طبقة Sub نقية لإسناد الإيقاع',
    defaultColor: '#10B981',
    defaultCutoff: 950,
    defaultReverb: 0.05,
    defaultDelay: 0.04,
  },
  synth: {
    type: 'synth',
    category: 'bass-synth',
    label: 'سنثسيزر',
    englishLabel: 'Lead / Pad Synth',
    description: 'موجات مزدوجة دافئة للّيد والميلودي والبادز العصرية',
    defaultColor: '#A78BFA',
    defaultCutoff: 4600,
    defaultReverb: 0.34,
    defaultDelay: 0.28,
  },
  drums: {
    type: 'drums',
    category: 'rhythm',
    label: 'إيقاعات وطبلة',
    englishLabel: 'Drums & Tabla',
    description: 'دُم · تَك · كَا · رقّ · Kick · Snare · Clap · Hi-Hat · Tom',
    defaultColor: '#F59E0B',
    defaultCutoff: 15000,
    defaultReverb: 0.16,
    defaultDelay: 0.05,
  },
};

export const INSTRUMENTS_LIST: InstrumentMeta[] = Object.values(INSTRUMENTS_META);

export const TIME_SIGNATURES: Array<{ beatsPerBar: number; beatUnit: 4 | 8; label: string }> = [
  { beatsPerBar: 2, beatUnit: 4, label: '2/4' },
  { beatsPerBar: 3, beatUnit: 4, label: '3/4' },
  { beatsPerBar: 4, beatUnit: 4, label: '4/4' },
  { beatsPerBar: 5, beatUnit: 4, label: '5/4' },
  { beatsPerBar: 6, beatUnit: 8, label: '6/8' },
  { beatsPerBar: 7, beatUnit: 8, label: '7/8' },
];

export const TRACK_COLORS = [
  '#F59E0B',
  '#D97706',
  '#FB7185',
  '#2DD4BF',
  '#38BDF8',
  '#10B981',
  '#A78BFA',
  '#C084FC',
  '#F97316',
  '#22D3EE',
];

export function formatBeatsPosition(beat: number, beatsPerBar = 4): string {
  const safe = Math.max(0, beat);
  const bpb = Math.max(1, beatsPerBar);
  const bar = Math.floor(safe / bpb) + 1;
  const beatInBar = Math.floor(safe % bpb) + 1;
  const stepInBeat = Math.floor((safe % 1) * 4) + 1;
  return `${String(bar).padStart(3, '0')}:${beatInBar}:${stepInBeat}`;
}

export function formatSeconds(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
