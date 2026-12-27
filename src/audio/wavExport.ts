import { DawProject, Track } from '../types/daw';
import { createImpulseResponse, triggerVoice } from './synthEngine';

function getActiveTracks(tracks: Track[]): Track[] {
  const anySolo = tracks.some((t) => t.solo);
  return tracks.filter((t) => (anySolo ? t.solo : !t.muted));
}

export function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function renderProjectToAudioBuffer(
  project: DawProject,
  audioBufferMap: Map<string, AudioBuffer>,
  includeTail = true
): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const bpb = Math.max(1, project.beatsPerBar || 4);
  const totalBeats = project.bars * bpb;
  const secPerBeat = 60 / Math.max(40, Math.min(240, project.bpm));
  const tailSec = includeTail ? 2.0 : 0.25;
  const durationSec = totalBeats * secPerBeat + tailSec;
  const totalFrames = Math.ceil(durationSec * sampleRate);

  const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

  const masterGain = offline.createGain();
  masterGain.gain.value = project.masterVolume;

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.16;

  const reverb = offline.createConvolver();
  reverb.buffer = createImpulseResponse(offline, 2.2, 2.8);
  const reverbReturn = offline.createGain();
  reverbReturn.gain.value = 0.55;
  reverb.connect(reverbReturn);
  reverbReturn.connect(masterGain);

  const delayNode = offline.createDelay(2.0);
  delayNode.delayTime.value = Math.min(1.5, secPerBeat * 0.75);
  const delayFeedback = offline.createGain();
  delayFeedback.gain.value = 0.34;
  const delayFilter = offline.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 3600;
  const delayReturn = offline.createGain();
  delayReturn.gain.value = 0.45;

  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(delayReturn);
  delayReturn.connect(masterGain);

  masterGain.connect(compressor);
  compressor.connect(offline.destination);

  const activeTracks = getActiveTracks(project.tracks);

  for (const track of activeTracks) {
    const filter = offline.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.max(200, Math.min(18000, track.cutoff));
    filter.Q.value = 0.7;

    const vol = offline.createGain();
    vol.gain.value = track.volume;

    const pan = offline.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, track.pan));

    const revSend = offline.createGain();
    revSend.gain.value = track.reverb;

    const delSend = offline.createGain();
    delSend.gain.value = track.delay;

    filter.connect(vol);
    vol.connect(pan);
    pan.connect(masterGain);
    pan.connect(revSend);
    revSend.connect(reverb);
    pan.connect(delSend);
    delSend.connect(delayNode);

    if (track.kind === 'instrument') {
      for (const note of track.notes) {
        if (note.startBeat >= totalBeats) continue;
        triggerVoice({
          ctx: offline,
          destination: filter,
          instrument: track.instrument,
          pitch: note.pitch,
          startTime: note.startBeat * secPerBeat,
          durationSec: Math.max(0.05, note.durationBeats * secPerBeat),
          velocity: note.velocity,
        });
      }
    } else {
      for (const clip of track.audioClips) {
        const buf = audioBufferMap.get(clip.id);
        if (!buf || clip.startBeat >= totalBeats) continue;
        const src = offline.createBufferSource();
        src.buffer = buf;
        src.connect(filter);
        const startTime = Math.max(0, clip.startBeat * secPerBeat);
        const maxDur = Math.max(0.05, durationSec - startTime);
        src.start(startTime, 0, Math.min(buf.duration, maxDur));
      }
    }
  }

  return offline.startRendering();
}

export async function renderProjectToWav(
  project: DawProject,
  audioBufferMap: Map<string, AudioBuffer>
): Promise<Blob> {
  const rendered = await renderProjectToAudioBuffer(project, audioBufferMap, true);
  return encodeAudioBufferToWav(rendered);
}
