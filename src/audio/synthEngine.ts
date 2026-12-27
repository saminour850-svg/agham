import { InstrumentType } from '../types/daw';
import { midiToFreq } from './notes';

const noiseBufferCache = new WeakMap<BaseAudioContext, AudioBuffer>();

export function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const cached = noiseBufferCache.get(ctx);
  if (cached) return cached;
  const length = Math.floor(ctx.sampleRate * 1.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

export function createImpulseResponse(
  ctx: BaseAudioContext,
  duration = 2.3,
  decay = 2.6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      const white = Math.random() * 2 - 1;
      last = last * 0.54 + white * 0.46;
      channelData[i] = last * env * (ch === 0 ? 1 : 0.96);
    }
  }
  return impulse;
}

export interface VoiceTriggerParams {
  ctx: BaseAudioContext;
  destination: AudioNode;
  instrument: InstrumentType;
  pitch: number;
  startTime: number;
  durationSec: number;
  velocity?: number;
}

export interface ActiveVoiceHandle {
  stop: (releaseTime?: number) => void;
}

function makeStopHandle(
  ctx: BaseAudioContext,
  env: GainNode,
  nodes: AudioScheduledSourceNode[],
  releaseTau = 0.08
): ActiveVoiceHandle {
  return {
    stop: (when?: number) => {
      const rel = Math.max(ctx.currentTime, when ?? ctx.currentTime);
      env.gain.cancelScheduledValues(rel);
      env.gain.setTargetAtTime(0.0001, rel, releaseTau);
      const stopAt = rel + releaseTau * 4.5 + 0.05;
      nodes.forEach((n) => {
        try {
          n.stop(stopAt);
        } catch {
          // Already stopped
        }
      });
    },
  };
}

export function triggerVoice({
  ctx,
  destination,
  instrument,
  pitch,
  startTime,
  durationSec,
  velocity = 0.85,
}: VoiceTriggerParams): ActiveVoiceHandle {
  const t0 = Math.max(ctx.currentTime, startTime);
  const vel = Math.max(0.05, Math.min(1, velocity));
  const dur = Math.max(0.04, durationSec);

  if (instrument === 'drums') {
    triggerDrumVoice(ctx, destination, pitch, t0, vel);
    return { stop: () => {} };
  }

  const freq = midiToFreq(pitch);

  // 1. GRAND PIANO
  if (instrument === 'piano') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(Math.min(13000, freq * 9 * (0.6 + vel * 0.5)), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.2), t0 + Math.min(1.2, dur + 0.35));

    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t0);

    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.28 * vel, t0);
    g2.gain.exponentialRampToValueAtTime(0.001, t0 + Math.min(1.3, dur + 0.4));

    const o3 = ctx.createOscillator();
    o3.type = 'sine';
    o3.frequency.setValueAtTime(freq * 3, t0);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.1 * vel, t0);
    g3.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);

    const hammer = ctx.createBufferSource();
    hammer.buffer = getNoiseBuffer(ctx);
    const hFilter = ctx.createBiquadFilter();
    hFilter.type = 'bandpass';
    hFilter.frequency.value = Math.min(4800, freq * 4.2);
    hFilter.Q.value = 1.5;
    const hGain = ctx.createGain();
    hGain.gain.setValueAtTime(0.09 * vel, t0);
    hGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.025);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.42 * vel, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.14 * vel), t0 + 0.28);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.5);

    o1.connect(filter);
    o2.connect(g2);
    g2.connect(filter);
    o3.connect(g3);
    g3.connect(filter);
    hammer.connect(hFilter);
    hFilter.connect(hGain);
    hGain.connect(filter);
    filter.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.55;
    o1.start(t0);
    o2.start(t0);
    o3.start(t0);
    hammer.start(t0);
    o1.stop(endAt);
    o2.stop(endAt);
    o3.stop(endAt);
    hammer.stop(t0 + 0.04);
    return makeStopHandle(ctx, env, [o1, o2, o3], 0.08);
  }

  // 2. ELECTRIC PIANO (Rhodes-style tine warmth)
  if (instrument === 'epiano') {
    const env = ctx.createGain();
    const oBody = ctx.createOscillator();
    oBody.type = 'sine';
    oBody.frequency.setValueAtTime(freq, t0);

    const oTine = ctx.createOscillator();
    oTine.type = 'sine';
    oTine.frequency.setValueAtTime(freq * 4, t0);
    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(0.14 * vel, t0);
    tineGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);

    // Subtle tremolo
    const trem = ctx.createOscillator();
    trem.frequency.value = 4.2;
    const tremGain = ctx.createGain();
    tremGain.gain.value = 0.04;
    trem.connect(tremGain);
    tremGain.connect(env.gain);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.38 * vel, t0 + 0.01);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.2 * vel), t0 + 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.48);

    oBody.connect(env);
    oTine.connect(tineGain);
    tineGain.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.52;
    oBody.start(t0);
    oTine.start(t0);
    trem.start(t0);
    oBody.stop(endAt);
    oTine.stop(endAt);
    trem.stop(endAt);
    return makeStopHandle(ctx, env, [oBody, oTine, trem], 0.09);
  }

  // 3. ARABIC OUD (Wooden double-course plucked string with subtle oriental pitch glide & vibrato)
  if (instrument === 'oud') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(Math.min(7200, freq * 7.5), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.9), t0 + Math.min(0.45, dur + 0.1));

    // Wooden hollow body resonance formant around 240Hz
    const bodyRes = ctx.createBiquadFilter();
    bodyRes.type = 'peaking';
    bodyRes.frequency.value = 285;
    bodyRes.Q.value = 2.4;
    bodyRes.gain.value = 6;

    // Double course strings (slightly detuned for authentic Oud chorus)
    const oA = ctx.createOscillator();
    oA.type = 'sawtooth';
    oA.frequency.setValueAtTime(freq * 0.992, t0);
    oA.frequency.exponentialRampToValueAtTime(freq, t0 + 0.032); // Subtle eastern slide into note

    const oB = ctx.createOscillator();
    oB.type = 'triangle';
    oB.frequency.setValueAtTime(freq * 1.002, t0);
    oB.detune.setValueAtTime(4.5, t0);

    // Gentle vibrato on sustained oud notes
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.4;
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, t0);
    vibGain.gain.linearRampToValueAtTime(Math.min(4.2, freq * 0.008), t0 + 0.18);
    vib.connect(vibGain);
    vibGain.connect(oA.frequency);
    vibGain.connect(oB.frequency);

    // Plectrum (Risha) wooden attack noise
    const risha = ctx.createBufferSource();
    risha.buffer = getNoiseBuffer(ctx);
    const rFilter = ctx.createBiquadFilter();
    rFilter.type = 'bandpass';
    rFilter.frequency.value = Math.min(3400, freq * 3.8);
    rFilter.Q.value = 2.2;
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.24 * vel, t0);
    rGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.024);

    const gA = ctx.createGain();
    gA.gain.value = 0.28;
    const gB = ctx.createGain();
    gB.gain.value = 0.34;

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.48 * vel, t0 + 0.007);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.18 * vel), t0 + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.42);

    oA.connect(gA);
    oB.connect(gB);
    gA.connect(filter);
    gB.connect(filter);
    risha.connect(rFilter);
    rFilter.connect(rGain);
    rGain.connect(filter);
    filter.connect(bodyRes);
    bodyRes.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.46;
    oA.start(t0);
    oB.start(t0);
    vib.start(t0);
    risha.start(t0);
    oA.stop(endAt);
    oB.stop(endAt);
    vib.stop(endAt);
    risha.stop(t0 + 0.035);
    return makeStopHandle(ctx, env, [oA, oB, vib], 0.07);
  }

  // 4. ACOUSTIC GUITAR
  if (instrument === 'guitar-acoustic') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(Math.min(8200, freq * 8.5), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 2.1), t0 + 0.32);

    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = 'sawtooth';
    o2.frequency.setValueAtTime(freq, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;

    const pluck = ctx.createBufferSource();
    pluck.buffer = getNoiseBuffer(ctx);
    const pFilter = ctx.createBiquadFilter();
    pFilter.type = 'bandpass';
    pFilter.frequency.value = Math.min(4200, freq * 4.5);
    pFilter.Q.value = 1.4;
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.18 * vel, t0);
    pGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.02);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.45 * vel, t0 + 0.006);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.14 * vel), t0 + 0.26);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.38);

    o1.connect(filter);
    o2.connect(g2);
    g2.connect(filter);
    pluck.connect(pFilter);
    pFilter.connect(pGain);
    pGain.connect(filter);
    filter.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.42;
    o1.start(t0);
    o2.start(t0);
    pluck.start(t0);
    o1.stop(endAt);
    o2.stop(endAt);
    pluck.stop(t0 + 0.03);
    return makeStopHandle(ctx, env, [o1, o2], 0.07);
  }

  // 5. CLEAN ELECTRIC GUITAR
  if (instrument === 'guitar-electric') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(Math.min(9000, freq * 7), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 2.5), t0 + 0.24);

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t0);
    o2.frequency.setValueAtTime(freq, t0);
    o1.detune.setValueAtTime(-5, t0);
    o2.detune.setValueAtTime(6, t0);

    const g1 = ctx.createGain();
    g1.gain.value = 0.22;
    const g2 = ctx.createGain();
    g2.gain.value = 0.28;

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.4 * vel, t0 + 0.007);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.22 * vel), t0 + 0.22);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.42);

    o1.connect(g1);
    o2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);
    filter.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.45;
    o1.start(t0);
    o2.start(t0);
    o1.stop(endAt);
    o2.stop(endAt);
    return makeStopHandle(ctx, env, [o1, o2], 0.07);
  }

  // 6. VIOLIN / BOWED STRINGS
  if (instrument === 'violin') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.85;
    filter.frequency.setValueAtTime(Math.max(700, freq * 3.8), t0);

    const bodyEQ = ctx.createBiquadFilter();
    bodyEQ.type = 'peaking';
    bodyEQ.frequency.value = 520;
    bodyEQ.Q.value = 1.4;
    bodyEQ.gain.value = 4;

    const detunes = [-9, 0, 9];
    const oscs = detunes.map((detune) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, t0);
      o.detune.setValueAtTime(detune, t0);
      const g = ctx.createGain();
      g.gain.value = 0.12;
      o.connect(g);
      g.connect(filter);
      return o;
    });

    // Expressive bowing vibrato
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.6;
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, t0);
    vibGain.gain.linearRampToValueAtTime(freq * 0.011, t0 + 0.24);
    vib.connect(vibGain);
    oscs.forEach((o) => vibGain.connect(o.frequency));

    const attack = Math.min(0.24, dur * 0.42);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.32 * vel, t0 + attack);
    env.gain.setValueAtTime(0.28 * vel, t0 + Math.max(attack, dur));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.48);

    filter.connect(bodyEQ);
    bodyEQ.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.55;
    oscs.forEach((o) => {
      o.start(t0);
      o.stop(endAt);
    });
    vib.start(t0);
    vib.stop(endAt);
    return makeStopHandle(ctx, env, [...oscs, vib], 0.14);
  }

  // 7. PIZZICATO STRINGS
  if (instrument === 'pizzicato') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(6000, freq * 5.2), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(350, freq * 1.5), t0 + 0.16);

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t0);
    o2.frequency.setValueAtTime(freq, t0);
    o1.detune.value = -4;
    o2.detune.value = 4;

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.42 * vel, t0 + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

    o1.connect(filter);
    o2.connect(filter);
    filter.connect(env);
    env.connect(destination);

    o1.start(t0);
    o2.start(t0);
    o1.stop(t0 + 0.28);
    o2.stop(t0 + 0.28);
    return makeStopHandle(ctx, env, [o1, o2], 0.04);
  }

  // 8. FLUTE / ARABIC NAY (Breathy wind voice with airy noise + gentle vibrato)
  if (instrument === 'flute') {
    const env = ctx.createGain();
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq * 0.99, t0);
    o1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.06);

    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.setValueAtTime(freq * 2, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.08;

    const vib = ctx.createOscillator();
    vib.frequency.value = 5.1;
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, t0);
    vibGain.gain.linearRampToValueAtTime(freq * 0.012, t0 + 0.2);
    vib.connect(vibGain);
    vibGain.connect(o1.frequency);

    // Breathy air noise
    const breath = ctx.createBufferSource();
    breath.buffer = getNoiseBuffer(ctx);
    const bFilter = ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.value = Math.min(4800, freq * 2.1);
    bFilter.Q.value = 3.2;
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.11 * vel, t0);
    bGain.gain.exponentialRampToValueAtTime(0.03 * vel, t0 + 0.14);

    const attack = Math.min(0.1, dur * 0.35);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.36 * vel, t0 + attack);
    env.gain.setValueAtTime(0.3 * vel, t0 + Math.max(attack, dur));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.26);

    o1.connect(env);
    o2.connect(g2);
    g2.connect(env);
    breath.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.3;
    o1.start(t0);
    o2.start(t0);
    vib.start(t0);
    breath.start(t0);
    o1.stop(endAt);
    o2.stop(endAt);
    vib.stop(endAt);
    breath.stop(endAt);
    return makeStopHandle(ctx, env, [o1, o2, vib, breath], 0.09);
  }

  // 9. BRASS ENSEMBLE
  if (instrument === 'brass') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(Math.max(300, freq * 1.4), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.min(7200, freq * 5.8), t0 + 0.09);
    filter.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 3.0), t0 + Math.max(0.18, dur));

    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, t0);
    o2.frequency.setValueAtTime(freq, t0);
    o1.detune.value = -6;
    o2.detune.value = 7;

    const mix = ctx.createGain();
    mix.gain.value = 0.2;

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.42 * vel, t0 + 0.055);
    env.gain.setValueAtTime(0.32 * vel, t0 + Math.max(0.06, dur));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.2);

    o1.connect(mix);
    o2.connect(mix);
    mix.connect(filter);
    filter.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.25;
    o1.start(t0);
    o2.start(t0);
    o1.stop(endAt);
    o2.stop(endAt);
    return makeStopHandle(ctx, env, [o1, o2], 0.07);
  }

  // 10. SAXOPHONE (Warm mellow reed with formant filter + vibrato)
  if (instrument === 'sax') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.6;
    filter.frequency.setValueAtTime(Math.min(4800, freq * 4.5), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(450, freq * 2.4), t0 + Math.max(0.2, dur));

    const formant = ctx.createBiquadFilter();
    formant.type = 'peaking';
    formant.frequency.value = 1150;
    formant.Q.value = 2.2;
    formant.gain.value = 5.5;

    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, t0);
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.setValueAtTime(freq, t0);
    const g2 = ctx.createGain();
    g2.gain.value = 0.09;

    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0, t0);
    vibGain.gain.linearRampToValueAtTime(freq * 0.01, t0 + 0.16);
    vib.connect(vibGain);
    vibGain.connect(o1.frequency);
    vibGain.connect(o2.frequency);

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.36 * vel, t0 + 0.045);
    env.gain.setValueAtTime(0.28 * vel, t0 + Math.max(0.05, dur));
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.2);

    o1.connect(filter);
    o2.connect(g2);
    g2.connect(filter);
    filter.connect(formant);
    formant.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.24;
    o1.start(t0);
    o2.start(t0);
    vib.start(t0);
    o1.stop(endAt);
    o2.stop(endAt);
    vib.stop(endAt);
    return makeStopHandle(ctx, env, [o1, o2, vib], 0.07);
  }

  // 11. ANALOG BASS
  if (instrument === 'bass') {
    const env = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3.0;
    filter.frequency.setValueAtTime(Math.min(2500, freq * 6.2), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(115, freq * 1.85), t0 + 0.18);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, t0);
    const body = ctx.createOscillator();
    body.type = 'sawtooth';
    body.frequency.setValueAtTime(freq, t0);
    const subG = ctx.createGain();
    subG.gain.value = 0.48;
    const bodyG = ctx.createGain();
    bodyG.gain.value = 0.24;

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.55 * vel, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.34 * vel), t0 + 0.15);
    env.gain.setValueAtTime(Math.max(0.001, 0.29 * vel), t0 + dur);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.12);

    sub.connect(subG);
    body.connect(bodyG);
    subG.connect(filter);
    bodyG.connect(filter);
    filter.connect(env);
    env.connect(destination);

    const endAt = t0 + dur + 0.16;
    sub.start(t0);
    body.start(t0);
    sub.stop(endAt);
    body.stop(endAt);
    return makeStopHandle(ctx, env, [sub, body], 0.05);
  }

  // 12. LEAD / PAD SYNTH
  const env = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 2.5;
  filter.frequency.setValueAtTime(Math.min(10500, freq * 6.5), t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 2.3), t0 + Math.min(0.4, dur));

  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscB.type = 'triangle';
  oscA.frequency.setValueAtTime(freq, t0);
  oscB.frequency.setValueAtTime(freq, t0);
  oscA.detune.setValueAtTime(-6, t0);
  oscB.detune.setValueAtTime(7, t0);

  const mixA = ctx.createGain();
  mixA.gain.value = 0.22;
  const mixB = ctx.createGain();
  mixB.gain.value = 0.28;

  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(0.32 * vel, t0 + 0.02);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.2 * vel), t0 + 0.16);
  env.gain.setValueAtTime(Math.max(0.001, 0.2 * vel), t0 + dur);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.28);

  oscA.connect(mixA);
  oscB.connect(mixB);
  mixA.connect(filter);
  mixB.connect(filter);
  filter.connect(env);
  env.connect(destination);

  const endAt = t0 + dur + 0.34;
  oscA.start(t0);
  oscB.start(t0);
  oscA.stop(endAt);
  oscB.stop(endAt);
  return makeStopHandle(ctx, env, [oscA, oscB], 0.07);
}

function triggerDrumVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  pitch: number,
  t0: number,
  vel: number
) {
  // EASTERN TABLA DUM (35) — Deep resonant goblet drum thump
  if (pitch === 35) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(162, t0);
    osc.frequency.exponentialRampToValueAtTime(84, t0 + 0.07);
    osc.frequency.exponentialRampToValueAtTime(66, t0 + 0.26);

    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(240, t0);
    overtone.frequency.exponentialRampToValueAtTime(128, t0 + 0.09);
    const overG = ctx.createGain();
    overG.gain.setValueAtTime(0.24 * vel, t0);
    overG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);

    const slap = ctx.createBufferSource();
    slap.buffer = getNoiseBuffer(ctx);
    const slapFilter = ctx.createBiquadFilter();
    slapFilter.type = 'bandpass';
    slapFilter.frequency.value = 680;
    const slapG = ctx.createGain();
    slapG.gain.setValueAtTime(0.2 * vel, t0);
    slapG.gain.exponentialRampToValueAtTime(0.001, t0 + 0.022);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.92 * vel, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);

    osc.connect(env);
    overtone.connect(overG);
    overG.connect(env);
    env.connect(destination);
    slap.connect(slapFilter);
    slapFilter.connect(slapG);
    slapG.connect(destination);

    osc.start(t0);
    osc.stop(t0 + 0.38);
    overtone.start(t0);
    overtone.stop(t0 + 0.15);
    slap.start(t0);
    slap.stop(t0 + 0.03);
    return;
  }

  // EASTERN TABLA TAK (40) — Crisp bright rim snap
  if (pitch === 40) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, t0);
    osc.frequency.exponentialRampToValueAtTime(340, t0 + 0.055);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.55 * vel, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);

    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2850;
    bp.Q.value = 2.4;
    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.45 * vel, t0);
    nEnv.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);

    osc.connect(env);
    env.connect(destination);
    noise.connect(bp);
    bp.connect(nEnv);
    nEnv.connect(destination);

    osc.start(t0);
    osc.stop(t0 + 0.11);
    noise.start(t0);
    noise.stop(t0 + 0.07);
    return;
  }

  // EASTERN TABLA KA / SAK (41) — Tight muted finger slap
  if (pitch === 41) {
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2100;
    bp.Q.value = 3.2;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.32 * vel, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.042);

    noise.connect(bp);
    bp.connect(env);
    env.connect(destination);
    noise.start(t0);
    noise.stop(t0 + 0.05);
    return;
  }

  // EASTERN RIQ / SHAKER (44) — Metallic jingle tambourine shimmer
  if (pitch === 44) {
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5400;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 8400;
    bp.Q.value = 1.6;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, t0);
    env.gain.linearRampToValueAtTime(0.28 * vel, t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(env);
    env.connect(destination);
    noise.start(t0);
    noise.stop(t0 + 0.11);
    return;
  }

  // WESTERN KICK (36)
  if (pitch === 36) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, t0);
    osc.frequency.exponentialRampToValueAtTime(44, t0 + 0.11);
    env.gain.setValueAtTime(0.95 * vel, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);

    const click = ctx.createBufferSource();
    click.buffer = getNoiseBuffer(ctx);
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.value = 1800;
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.18 * vel, t0);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.015);

    osc.connect(env);
    env.connect(destination);
    click.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(destination);

    osc.start(t0);
    osc.stop(t0 + 0.36);
    click.start(t0);
    click.stop(t0 + 0.025);
    return;
  }

  // SNARE (38)
  if (pitch === 38) {
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1100;
    const noiseEnv = ctx.createGain();
    noiseEnv.gain.setValueAtTime(0.45 * vel, t0);
    noiseEnv.gain.exponentialRampToValueAtTime(0.001, t0 + 0.19);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, t0);
    body.frequency.exponentialRampToValueAtTime(118, t0 + 0.08);
    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.42 * vel, t0);
    bodyEnv.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);

    noise.connect(hp);
    hp.connect(noiseEnv);
    noiseEnv.connect(destination);
    body.connect(bodyEnv);
    bodyEnv.connect(destination);

    noise.start(t0);
    noise.stop(t0 + 0.22);
    body.start(t0);
    body.stop(t0 + 0.14);
    return;
  }

  // CLAP (39)
  if (pitch === 39) {
    const offsets = [0, 0.011, 0.022, 0.032];
    offsets.forEach((offset, idx) => {
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1550;
      bp.Q.value = 1.25;
      const env = ctx.createGain();
      const tail = idx === offsets.length - 1 ? 0.21 : 0.028;
      env.gain.setValueAtTime((idx === offsets.length - 1 ? 0.44 : 0.26) * vel, t0 + offset);
      env.gain.exponentialRampToValueAtTime(0.001, t0 + offset + tail);

      noise.connect(bp);
      bp.connect(env);
      env.connect(destination);
      noise.start(t0 + offset);
      noise.stop(t0 + offset + tail + 0.02);
    });
    return;
  }

  // CLOSED / OPEN HI-HAT (42 / 46)
  if (pitch === 42 || pitch === 46) {
    const isOpen = pitch === 46;
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = isOpen ? 6200 : 7600;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isOpen ? 9200 : 10200;
    bp.Q.value = 0.8;

    const env = ctx.createGain();
    const decay = isOpen ? 0.34 : 0.065;
    env.gain.setValueAtTime((isOpen ? 0.28 : 0.26) * vel, t0);
    env.gain.exponentialRampToValueAtTime(0.001, t0 + decay);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(env);
    env.connect(destination);

    noise.start(t0);
    noise.stop(t0 + decay + 0.02);
    return;
  }

  // LOW TOM (45)
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, t0);
  osc.frequency.exponentialRampToValueAtTime(78, t0 + 0.16);
  env.gain.setValueAtTime(0.62 * vel, t0);
  env.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);

  osc.connect(env);
  env.connect(destination);
  osc.start(t0);
  osc.stop(t0 + 0.28);
}

export function triggerMetronomeClick(
  ctx: BaseAudioContext,
  destination: AudioNode,
  time: number,
  isDownbeat: boolean
) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(isDownbeat ? 1320 : 880, time);
  env.gain.setValueAtTime(isDownbeat ? 0.22 : 0.12, time);
  env.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

  osc.connect(env);
  env.connect(destination);
  osc.start(time);
  osc.stop(time + 0.055);
}

export function extractWaveformPeaks(buffer: AudioBuffer, targetBars = 120): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / targetBars));
  const peaks: number[] = [];
  let maxVal = 0;

  for (let i = 0; i < targetBars; i++) {
    const start = i * blockSize;
    let peak = 0;
    for (let j = 0; j < blockSize && start + j < channel.length; j++) {
      const abs = Math.abs(channel[start + j]);
      if (abs > peak) peak = abs;
    }
    peaks.push(peak);
    if (peak > maxVal) maxVal = peak;
  }

  if (maxVal <= 0.0001) return peaks;
  return peaks.map((p) => Number((p / maxVal).toFixed(3)));
}
