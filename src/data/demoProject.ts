import { DawProject, MidiNote, Track } from '../types/daw';
import { INSTRUMENTS_META, RHYTHM_PRESETS, uid } from '../audio/notes';

const note = (
  pitch: number,
  startBeat: number,
  durationBeats: number,
  velocity = 0.82
): MidiNote => ({
  id: uid('n'),
  pitch,
  startBeat,
  durationBeats,
  velocity,
});

export function createDemoProject(): DawProject {
  // 100 BPM · 4 Bars · 4/4 in D Hijaz (D, Eb, F#, G, A, Bb, C, D)
  // Showcasing Eastern Tabla/Riq + Kick/Clap, Oud, Violin, Flute/Nay, Acoustic Guitar, Grand Piano, Bass
  const maqsum = RHYTHM_PRESETS.find((p) => p.id === 'maqsum')!;
  const drumNotes: MidiNote[] = [];

  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    for (const hit of maqsum.hits) {
      drumNotes.push(note(hit.pitch, b + hit.step * 0.25, 0.25, hit.velocity));
    }
    // Modern subtle clap accent on beat 2 & 4
    drumNotes.push(note(39, b + 1, 0.25, 0.36));
    drumNotes.push(note(39, b + 3, 0.25, 0.38));
    if (bar === 3) {
      drumNotes.push(note(40, b + 3.25, 0.25, 0.78));
      drumNotes.push(note(40, b + 3.5, 0.25, 0.86));
      drumNotes.push(note(35, b + 3.75, 0.25, 0.92));
    }
  }

  // Oud — expressive D Hijaz melody (D4=62, Eb4=63, F#4=66, G4=67, A4=69, Bb4=70, C5=72)
  const oudNotes: MidiNote[] = [
    // Bar 1
    note(62, 0, 0.5, 0.88),
    note(66, 0.5, 0.5, 0.84),
    note(67, 1.0, 0.5, 0.82),
    note(69, 1.5, 0.75, 0.9),
    note(67, 2.25, 0.25, 0.74),
    note(66, 2.5, 0.75, 0.86),
    note(63, 3.25, 0.75, 0.78),
    // Bar 2
    note(62, 4.0, 1.0, 0.9),
    note(69, 5.0, 0.5, 0.82),
    note(70, 5.5, 0.5, 0.86),
    note(69, 6.0, 0.5, 0.82),
    note(67, 6.5, 0.5, 0.78),
    note(66, 7.0, 0.5, 0.8),
    note(63, 7.5, 0.5, 0.74),
    // Bar 3
    note(62, 8.0, 0.5, 0.86),
    note(67, 8.5, 0.75, 0.88),
    note(69, 9.25, 0.5, 0.82),
    note(70, 9.75, 0.75, 0.88),
    note(69, 10.5, 0.5, 0.8),
    note(67, 11.0, 1.0, 0.82),
    // Bar 4 turnaround
    note(66, 12.0, 0.75, 0.85),
    note(63, 12.75, 0.5, 0.78),
    note(66, 13.25, 0.5, 0.82),
    note(63, 13.75, 0.5, 0.76),
    note(62, 14.25, 1.5, 0.92),
  ];

  // Violin — soaring emotional bowed phrases
  const violinNotes: MidiNote[] = [
    note(74, 0.0, 2.0, 0.68), // D5
    note(70, 2.0, 2.0, 0.66), // Bb4
    note(69, 4.0, 1.75, 0.72), // A4
    note(67, 5.75, 1.0, 0.66), // G4
    note(66, 6.75, 1.25, 0.7), // F#4
    note(75, 8.0, 1.5, 0.72), // Eb5
    note(74, 9.5, 1.5, 0.74), // D5
    note(70, 11.0, 1.0, 0.68), // Bb4
    note(69, 12.0, 2.0, 0.7), // A4
    note(62, 14.0, 2.0, 0.72), // D4
  ];

  // Flute / Nay — answering breathy motifs on beats 2–4
  const fluteNotes: MidiNote[] = [
    note(74, 1.5, 0.75, 0.58),
    note(73, 2.5, 0.5, 0.52), // wait: use D Hijaz notes -> 74, 70, 69, 67, 66
    note(70, 3.0, 0.75, 0.56),
    note(78, 9.0, 0.75, 0.6), // F#5
    note(74, 10.0, 1.0, 0.58),
    note(69, 13.0, 0.75, 0.55),
    note(66, 14.0, 1.25, 0.58),
  ].filter((n) => n.pitch !== 73);

  // Acoustic Guitar — gentle rhythmic arpeggio chords (D Major / Eb Major / Gm / D Major)
  const guitarNotes: MidiNote[] = [
    // Bar 1: D Hijaz (D-F#-A)
    note(50, 0, 0.5, 0.68),
    note(57, 0.5, 0.5, 0.56),
    note(62, 1.0, 0.5, 0.62),
    note(54, 1.5, 0.5, 0.54),
    note(50, 2.0, 0.5, 0.66),
    note(57, 2.5, 0.5, 0.55),
    note(54, 3.0, 0.5, 0.58),
    note(57, 3.5, 0.5, 0.52),
    // Bar 2: Eb (Eb-G-Bb)
    note(51, 4.0, 0.5, 0.68),
    note(58, 4.5, 0.5, 0.56),
    note(63, 5.0, 0.5, 0.62),
    note(55, 5.5, 0.5, 0.54),
    note(51, 6.0, 0.5, 0.66),
    note(58, 6.5, 0.5, 0.55),
    note(55, 7.0, 0.5, 0.58),
    note(58, 7.5, 0.5, 0.52),
    // Bar 3: Gm (G-Bb-D)
    note(55, 8.0, 0.5, 0.68),
    note(62, 8.5, 0.5, 0.56),
    note(58, 9.0, 0.5, 0.6),
    note(62, 9.5, 0.5, 0.54),
    note(55, 10.0, 0.5, 0.65),
    note(58, 10.5, 0.5, 0.55),
    note(62, 11.0, 0.5, 0.58),
    note(58, 11.5, 0.5, 0.5),
    // Bar 4: D
    note(50, 12.0, 0.5, 0.68),
    note(57, 12.5, 0.5, 0.56),
    note(54, 13.0, 0.5, 0.6),
    note(57, 13.5, 0.5, 0.54),
    note(50, 14.0, 1.75, 0.72),
  ];

  // Grand Piano — warm sustained harmonic voicings
  const pianoNotes: MidiNote[] = [
    ...[50, 54, 57, 62].map((p) => note(p, 0, 3.75, 0.56)),
    ...[51, 55, 58, 63].map((p) => note(p, 4, 3.75, 0.56)),
    ...[55, 58, 62].map((p) => note(p, 8, 3.75, 0.54)),
    ...[50, 54, 57, 62].map((p) => note(p, 12, 3.75, 0.58)),
  ];

  // Deep Bass
  const bassNotes: MidiNote[] = [
    note(38, 0, 1.5, 0.9), // D2
    note(38, 1.5, 0.5, 0.72),
    note(38, 2.5, 1.25, 0.86),
    note(39, 4, 1.5, 0.9), // Eb2
    note(39, 5.5, 0.5, 0.72),
    note(39, 6.5, 1.25, 0.84),
    note(43, 8, 1.5, 0.88), // G2
    note(41, 9.75, 0.75, 0.76),
    note(39, 10.5, 1.25, 0.82),
    note(38, 12, 1.75, 0.92), // D2
    note(38, 14, 1.75, 0.88),
  ];

  const tracks: Track[] = [
    {
      id: 'trk-drums',
      name: 'إيقاع مقسوم + درامز',
      kind: 'instrument',
      instrument: 'drums',
      color: INSTRUMENTS_META.drums.defaultColor,
      volume: 0.88,
      pan: 0,
      cutoff: INSTRUMENTS_META.drums.defaultCutoff,
      reverb: 0.16,
      delay: 0.04,
      muted: false,
      solo: false,
      notes: drumNotes,
      audioClips: [],
    },
    {
      id: 'trk-oud',
      name: 'عود شرقي',
      kind: 'instrument',
      instrument: 'oud',
      color: INSTRUMENTS_META.oud.defaultColor,
      volume: 0.82,
      pan: -0.18,
      cutoff: INSTRUMENTS_META.oud.defaultCutoff,
      reverb: 0.34,
      delay: 0.15,
      muted: false,
      solo: false,
      notes: oudNotes,
      audioClips: [],
    },
    {
      id: 'trk-violin',
      name: 'كمنجات شرقية',
      kind: 'instrument',
      instrument: 'violin',
      color: INSTRUMENTS_META.violin.defaultColor,
      volume: 0.54,
      pan: 0.2,
      cutoff: INSTRUMENTS_META.violin.defaultCutoff,
      reverb: 0.52,
      delay: 0.14,
      muted: false,
      solo: false,
      notes: violinNotes,
      audioClips: [],
    },
    {
      id: 'trk-flute',
      name: 'ناي / فلوت',
      kind: 'instrument',
      instrument: 'flute',
      color: INSTRUMENTS_META.flute.defaultColor,
      volume: 0.46,
      pan: -0.25,
      cutoff: INSTRUMENTS_META.flute.defaultCutoff,
      reverb: 0.48,
      delay: 0.22,
      muted: false,
      solo: false,
      notes: fluteNotes,
      audioClips: [],
    },
    {
      id: 'trk-guitar',
      name: 'جيتار أكوستيك',
      kind: 'instrument',
      instrument: 'guitar-acoustic',
      color: INSTRUMENTS_META['guitar-acoustic'].defaultColor,
      volume: 0.56,
      pan: 0.28,
      cutoff: INSTRUMENTS_META['guitar-acoustic'].defaultCutoff,
      reverb: 0.26,
      delay: 0.1,
      muted: false,
      solo: false,
      notes: guitarNotes,
      audioClips: [],
    },
    {
      id: 'trk-piano',
      name: 'بيانو جراند',
      kind: 'instrument',
      instrument: 'piano',
      color: INSTRUMENTS_META.piano.defaultColor,
      volume: 0.5,
      pan: -0.08,
      cutoff: INSTRUMENTS_META.piano.defaultCutoff,
      reverb: 0.3,
      delay: 0.1,
      muted: false,
      solo: false,
      notes: pianoNotes,
      audioClips: [],
    },
    {
      id: 'trk-bass',
      name: 'باس عميق',
      kind: 'instrument',
      instrument: 'bass',
      color: INSTRUMENTS_META.bass.defaultColor,
      volume: 0.78,
      pan: 0,
      cutoff: 880,
      reverb: 0.04,
      delay: 0,
      muted: false,
      solo: false,
      notes: bassNotes,
      audioClips: [],
    },
    {
      id: 'trk-audio-1',
      name: 'فوكال / تسجيل صوتي',
      kind: 'audio',
      instrument: 'piano',
      color: '#22D3EE',
      volume: 0.9,
      pan: 0,
      cutoff: 16000,
      reverb: 0.18,
      delay: 0.08,
      muted: false,
      solo: false,
      notes: [],
      audioClips: [],
    },
  ];

  return {
    id: 'proj-demo-hijaz',
    name: 'موسيقى الشرق — Demo',
    bpm: 100,
    bars: 4,
    beatsPerBar: 4,
    beatUnit: 4,
    masterVolume: 0.85,
    snap: 0.25,
    metronome: false,
    loop: true,
    tracks,
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptyProject(): DawProject {
  return {
    id: uid('proj'),
    name: 'مشروع جديد',
    bpm: 108,
    bars: 4,
    beatsPerBar: 4,
    beatUnit: 4,
    masterVolume: 0.85,
    snap: 0.25,
    metronome: true,
    loop: true,
    tracks: [
      {
        id: uid('trk'),
        name: 'عود شرقي',
        kind: 'instrument',
        instrument: 'oud',
        color: INSTRUMENTS_META.oud.defaultColor,
        volume: 0.82,
        pan: 0,
        cutoff: INSTRUMENTS_META.oud.defaultCutoff,
        reverb: 0.3,
        delay: 0.14,
        muted: false,
        solo: false,
        notes: [],
        audioClips: [],
      },
      {
        id: uid('trk'),
        name: 'إيقاعات وطبلة',
        kind: 'instrument',
        instrument: 'drums',
        color: INSTRUMENTS_META.drums.defaultColor,
        volume: 0.88,
        pan: 0,
        cutoff: INSTRUMENTS_META.drums.defaultCutoff,
        reverb: 0.15,
        delay: 0.04,
        muted: false,
        solo: false,
        notes: [],
        audioClips: [],
      },
      {
        id: uid('trk'),
        name: 'مسار صوتي',
        kind: 'audio',
        instrument: 'piano',
        color: '#22D3EE',
        volume: 0.9,
        pan: 0,
        cutoff: 16000,
        reverb: 0.18,
        delay: 0.08,
        muted: false,
        solo: false,
        notes: [],
        audioClips: [],
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}
