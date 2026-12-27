import { DawProject, InstrumentType, Track } from '../types/daw';
import {
  ActiveVoiceHandle,
  createImpulseResponse,
  triggerMetronomeClick,
  triggerVoice,
} from './synthEngine';

interface TrackChannelNodes {
  input: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
  reverbSend: GainNode;
  delaySend: GainNode;
}

class DawAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private reverb: ConvolverNode | null = null;
  private delayNode: DelayNode | null = null;
  private channels = new Map<string, TrackChannelNodes>();
  private audioBuffers = new Map<string, AudioBuffer>();
  private liveVoices = new Map<string, ActiveVoiceHandle>();
  private scheduledSources = new Set<AudioScheduledSourceNode>();

  // Transport state
  private isPlaying = false;
  private schedulerTimer: number | null = null;
  private rafId: number | null = null;
  private playStartCtxTime = 0;
  private playStartBeat = 0;
  private lastScheduledBeat = -0.0001;
  private lastScheduledMetronomeBeat = -1;
  private scheduledAudioClips = new Set<string>();
  private meterData: Float32Array<ArrayBuffer> | null = null;

  // Dynamic refs updated from React state
  private projectRef: DawProject | null = null;
  private onBeatUpdate: ((beat: number, activePitchesByTrack: Record<string, number[]>) => void) | null = null;
  private onStopCallback: (() => void) | null = null;

  // Keep track of note windows that are sounding during playback for live piano key illumination
  private activePlaybackNotes: Array<{ trackId: string; pitch: number; startTime: number; endTime: number }> = [];

  public async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.projectRef?.masterVolume ?? 0.85;

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.2;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
      this.meterData = new Float32Array(new ArrayBuffer(this.analyser.frequencyBinCount * 4));

      // Shared Plate Reverb
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = createImpulseResponse(this.ctx, 2.1, 2.8);
      const revReturn = this.ctx.createGain();
      revReturn.gain.value = 0.55;
      this.reverb.connect(revReturn);
      revReturn.connect(this.masterGain);

      // Shared Tempo Delay
      this.delayNode = this.ctx.createDelay(2.0);
      this.delayNode.delayTime.value = 0.42;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.34;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 3600;
      const delayReturn = this.ctx.createGain();
      delayReturn.gain.value = 0.42;

      this.delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(this.delayNode);
      delayFilter.connect(delayReturn);
      delayReturn.connect(this.masterGain);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    return this.ctx;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public syncProject(project: DawProject): void {
    this.projectRef = project;
    if (!this.ctx || !this.masterGain || !this.delayNode) return;

    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(project.masterVolume, now, 0.02);

    const secPerBeat = 60 / Math.max(40, Math.min(240, project.bpm));
    this.delayNode.delayTime.setTargetAtTime(Math.min(1.5, secPerBeat * 0.75), now, 0.05);

    const validIds = new Set<string>();
    const anySolo = project.tracks.some((t) => t.solo);

    for (const track of project.tracks) {
      validIds.add(track.id);
      const ch = this.ensureTrackChannel(track);
      const isAudible = anySolo ? track.solo : !track.muted;
      ch.input.frequency.setTargetAtTime(Math.max(200, Math.min(18000, track.cutoff)), now, 0.02);
      ch.gain.gain.setTargetAtTime(isAudible ? track.volume : 0, now, 0.015);
      ch.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, track.pan)), now, 0.02);
      ch.reverbSend.gain.setTargetAtTime(track.reverb, now, 0.02);
      ch.delaySend.gain.setTargetAtTime(track.delay, now, 0.02);
    }

    // Dispose removed tracks cleanly
    for (const [id, ch] of this.channels.entries()) {
      if (!validIds.has(id)) {
        try {
          ch.input.disconnect();
          ch.gain.disconnect();
          ch.pan.disconnect();
          ch.reverbSend.disconnect();
          ch.delaySend.disconnect();
        } catch {
          // Ignore
        }
        this.channels.delete(id);
      }
    }
  }

  private ensureTrackChannel(track: Track): TrackChannelNodes {
    const existing = this.channels.get(track.id);
    if (existing) return existing;

    const ctx = this.ctx!;
    const input = ctx.createBiquadFilter();
    input.type = 'lowpass';
    input.Q.value = 0.7;
    input.frequency.value = track.cutoff;

    const gain = ctx.createGain();
    gain.gain.value = track.muted ? 0 : track.volume;

    const pan = ctx.createStereoPanner();
    pan.pan.value = track.pan;

    const reverbSend = ctx.createGain();
    reverbSend.gain.value = track.reverb;

    const delaySend = ctx.createGain();
    delaySend.gain.value = track.delay;

    input.connect(gain);
    gain.connect(pan);
    pan.connect(this.masterGain!);
    pan.connect(reverbSend);
    reverbSend.connect(this.reverb!);
    pan.connect(delaySend);
    delaySend.connect(this.delayNode!);

    const nodes: TrackChannelNodes = { input, gain, pan, reverbSend, delaySend };
    this.channels.set(track.id, nodes);
    return nodes;
  }

  public setCallbacks(
    onBeatUpdate: (beat: number, activePitchesByTrack: Record<string, number[]>) => void,
    onStop: () => void
  ): void {
    this.onBeatUpdate = onBeatUpdate;
    this.onStopCallback = onStop;
  }

  public getAudioBuffers(): Map<string, AudioBuffer> {
    return this.audioBuffers;
  }

  public setAudioBuffer(clipId: string, buffer: AudioBuffer): void {
    this.audioBuffers.set(clipId, buffer);
  }

  public removeAudioBuffer(clipId: string): void {
    this.audioBuffers.delete(clipId);
  }

  public async decodeAudioFromBlob(blob: Blob): Promise<AudioBuffer> {
    const ctx = await this.ensureContext();
    const arrayBuffer = await blob.arrayBuffer();
    return ctx.decodeAudioData(arrayBuffer);
  }

  public async decodeAudioFromDataUrl(dataUrl: string): Promise<AudioBuffer> {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    return this.decodeAudioFromBlob(blob);
  }

  public async noteOn(track: Track, pitch: number, velocity = 0.85): Promise<void> {
    const ctx = await this.ensureContext();
    const channel = this.ensureTrackChannel(track);
    const voiceKey = `${track.id}:${pitch}`;

    // Release previous voice on same key cleanly
    const prev = this.liveVoices.get(voiceKey);
    if (prev) {
      prev.stop(ctx.currentTime);
      this.liveVoices.delete(voiceKey);
    }

    const handle = triggerVoice({
      ctx,
      destination: channel.input,
      instrument: track.instrument,
      pitch,
      startTime: ctx.currentTime,
      durationSec: track.instrument === 'drums' ? 0.5 : 3.5,
      velocity,
    });
    this.liveVoices.set(voiceKey, handle);
  }

  public noteOff(trackId: string, pitch: number): void {
    const voiceKey = `${trackId}:${pitch}`;
    const handle = this.liveVoices.get(voiceKey);
    if (handle && this.ctx) {
      handle.stop(this.ctx.currentTime);
      this.liveVoices.delete(voiceKey);
    }
  }

  public async previewInstrument(instrument: InstrumentType, pitch = 60): Promise<void> {
    const ctx = await this.ensureContext();
    if (!this.masterGain) return;
    triggerVoice({
      ctx,
      destination: this.masterGain,
      instrument,
      pitch: instrument === 'drums' ? 36 : pitch,
      startTime: ctx.currentTime,
      durationSec: 0.45,
      velocity: 0.78,
    });
  }

  public async start(fromBeat: number): Promise<void> {
    const ctx = await this.ensureContext();
    const project = this.projectRef;
    if (!project) return;

    this.stopScheduledAudio();
    this.syncProject(project);

    this.isPlaying = true;
    this.playStartBeat = Math.max(0, fromBeat);
    this.playStartCtxTime = ctx.currentTime + 0.03;
    this.lastScheduledBeat = this.playStartBeat - 0.0001;
    this.lastScheduledMetronomeBeat = Math.floor(this.playStartBeat) - 1;
    this.scheduledAudioClips.clear();
    this.activePlaybackNotes = [];

    // Schedule audio clips that are already active at playStartBeat
    this.scheduleMidPlayAudioClips(project, this.playStartBeat, this.playStartCtxTime);

    this.schedulerTimer = window.setInterval(() => this.runScheduler(), 25);
    this.runVisualLoop();
  }

  public pause(): number {
    const beat = this.getCurrentBeat();
    this.stopTimersAndAudio();
    this.isPlaying = false;
    return beat;
  }

  public stop(): void {
    this.stopTimersAndAudio();
    this.isPlaying = false;
    this.playStartBeat = 0;
    this.lastScheduledBeat = -0.0001;
    this.activePlaybackNotes = [];
    this.onBeatUpdate?.(0, {});
  }

  public seek(beat: number): void {
    const project = this.projectRef;
    const bpb = project ? Math.max(1, project.beatsPerBar || 4) : 4;
    const totalBeats = project ? project.bars * bpb : 16;
    const clamped = Math.max(0, Math.min(totalBeats, beat));

    if (this.isPlaying && this.ctx && project) {
      this.stopScheduledAudio();
      this.playStartBeat = clamped;
      this.playStartCtxTime = this.ctx.currentTime + 0.025;
      this.lastScheduledBeat = clamped - 0.0001;
      this.lastScheduledMetronomeBeat = Math.floor(clamped) - 1;
      this.scheduledAudioClips.clear();
      this.activePlaybackNotes = [];
      this.scheduleMidPlayAudioClips(project, clamped, this.playStartCtxTime);
    } else {
      this.playStartBeat = clamped;
      this.onBeatUpdate?.(clamped, {});
    }
  }

  public getCurrentBeat(): number {
    if (!this.isPlaying || !this.ctx || !this.projectRef) {
      return this.playStartBeat;
    }
    const secPerBeat = 60 / Math.max(40, Math.min(240, this.projectRef.bpm));
    const elapsedSec = Math.max(0, this.ctx.currentTime - this.playStartCtxTime);
    const bpb = Math.max(1, this.projectRef.beatsPerBar || 4);
    const totalBeats = this.projectRef.bars * bpb;
    const raw = this.playStartBeat + elapsedSec / secPerBeat;
    return this.projectRef.loop ? raw % totalBeats : Math.min(totalBeats, raw);
  }

  public getMasterLevel(): number {
    if (!this.analyser || !this.meterData) return 0;
    this.analyser.getFloatTimeDomainData(this.meterData);
    let peak = 0;
    for (let i = 0; i < this.meterData.length; i++) {
      const abs = Math.abs(this.meterData[i]);
      if (abs > peak) peak = abs;
    }
    return Math.min(1, peak * 1.45);
  }

  private scheduleMidPlayAudioClips(project: DawProject, fromBeat: number, ctxStartTime: number) {
    if (!this.ctx) return;
    const secPerBeat = 60 / Math.max(40, Math.min(240, project.bpm));
    for (const track of project.tracks) {
      if (track.kind !== 'audio') continue;
      const channel = this.ensureTrackChannel(track);
      for (const clip of track.audioClips) {
        const buffer = this.audioBuffers.get(clip.id);
        if (!buffer) continue;
        const clipEndBeat = clip.startBeat + buffer.duration / secPerBeat;
        if (fromBeat >= clip.startBeat && fromBeat < clipEndBeat) {
          const offsetSec = (fromBeat - clip.startBeat) * secPerBeat;
          const src = this.ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(channel.input);
          src.start(ctxStartTime, offsetSec);
          this.scheduledSources.add(src);
          this.scheduledAudioClips.add(clip.id);
          src.onended = () => {
            this.scheduledSources.delete(src);
          };
        }
      }
    }
  }

  private runScheduler(): void {
    const ctx = this.ctx;
    const project = this.projectRef;
    if (!this.isPlaying || !ctx || !project) return;

    const secPerBeat = 60 / Math.max(40, Math.min(240, project.bpm));
    const bpb = Math.max(1, project.beatsPerBar || 4);
    const totalBeats = project.bars * bpb;
    const lookAheadSec = 0.12;
    const nowCtx = ctx.currentTime;
    const elapsedSec = nowCtx - this.playStartCtxTime;
    const currentBeatUnwrapped = this.playStartBeat + Math.max(0, elapsedSec) / secPerBeat;
    const scheduleUntilBeat = currentBeatUnwrapped + lookAheadSec / secPerBeat;

    // Handle non-loop stop when reaching end
    if (!project.loop && currentBeatUnwrapped >= totalBeats) {
      this.stop();
      this.onStopCallback?.();
      return;
    }

    // Wrap loop cleanly
    let fromBeat = this.lastScheduledBeat;
    let toBeat = scheduleUntilBeat;

    // Schedule metronome clicks
    if (project.metronome && this.masterGain) {
      const startBeatInt = Math.floor(Math.max(0, fromBeat)) + 1;
      const endBeatInt = Math.floor(toBeat);
      for (let b = startBeatInt; b <= endBeatInt; b++) {
        if (b <= this.lastScheduledMetronomeBeat) continue;
        const wrapped = ((b % totalBeats) + totalBeats) % totalBeats;
        const clickTime = this.playStartCtxTime + (b - this.playStartBeat) * secPerBeat;
        if (clickTime >= nowCtx - 0.01) {
          triggerMetronomeClick(ctx, this.masterGain, clickTime, wrapped % bpb === 0);
        }
        this.lastScheduledMetronomeBeat = b;
      }
    }

    // Step across unwrapped beat timeline so loop boundaries never miss a single note
    const firstLoopIdx = Math.floor(Math.max(0, fromBeat) / totalBeats);
    const lastLoopIdx = Math.floor(Math.max(0, toBeat) / totalBeats);

    for (let loopIdx = firstLoopIdx; loopIdx <= lastLoopIdx; loopIdx++) {
      const baseOffset = loopIdx * totalBeats;
      if (loopIdx > 0 && !project.loop) break;

      for (const track of project.tracks) {
        const channel = this.ensureTrackChannel(track);

        if (track.kind === 'instrument') {
          for (const note of track.notes) {
            const unwrappedNoteStart = baseOffset + note.startBeat;
            if (unwrappedNoteStart > fromBeat && unwrappedNoteStart <= toBeat) {
              const startTime =
                this.playStartCtxTime + (unwrappedNoteStart - this.playStartBeat) * secPerBeat;
              if (startTime < nowCtx - 0.02) continue;

              const durSec = Math.max(0.05, note.durationBeats * secPerBeat);
              triggerVoice({
                ctx,
                destination: channel.input,
                instrument: track.instrument,
                pitch: note.pitch,
                startTime,
                durationSec: durSec,
                velocity: note.velocity,
              });

              this.activePlaybackNotes.push({
                trackId: track.id,
                pitch: note.pitch,
                startTime,
                endTime: startTime + Math.min(durSec, track.instrument === 'drums' ? 0.14 : durSec),
              });
            }
          }
        } else {
          // Audio clips
          for (const clip of track.audioClips) {
            const unwrappedClipStart = baseOffset + clip.startBeat;
            const instanceKey = `${loopIdx}:${clip.id}`;
            if (
              unwrappedClipStart > fromBeat &&
              unwrappedClipStart <= toBeat &&
              !this.scheduledAudioClips.has(instanceKey)
            ) {
              const buffer = this.audioBuffers.get(clip.id);
              if (!buffer) continue;
              const startTime =
                this.playStartCtxTime + (unwrappedClipStart - this.playStartBeat) * secPerBeat;
              if (startTime < nowCtx - 0.02) continue;

              const src = ctx.createBufferSource();
              src.buffer = buffer;
              src.connect(channel.input);
              src.start(startTime);
              this.scheduledSources.add(src);
              this.scheduledAudioClips.add(instanceKey);
              src.onended = () => {
                this.scheduledSources.delete(src);
              };
            }
          }
        }
      }
    }

    this.lastScheduledBeat = toBeat;

    // Clean expired visual note markers
    this.activePlaybackNotes = this.activePlaybackNotes.filter((m) => m.endTime > nowCtx - 0.05);
  }

  private runVisualLoop = (): void => {
    if (!this.isPlaying || !this.ctx) return;
    const nowCtx = this.ctx.currentTime;
    const activeByTrack: Record<string, number[]> = {};

    for (const marker of this.activePlaybackNotes) {
      if (nowCtx >= marker.startTime - 0.01 && nowCtx <= marker.endTime) {
        if (!activeByTrack[marker.trackId]) {
          activeByTrack[marker.trackId] = [];
        }
        if (!activeByTrack[marker.trackId].includes(marker.pitch)) {
          activeByTrack[marker.trackId].push(marker.pitch);
        }
      }
    }

    this.onBeatUpdate?.(this.getCurrentBeat(), activeByTrack);
    this.rafId = window.requestAnimationFrame(this.runVisualLoop);
  };

  private stopScheduledAudio(): void {
    for (const src of this.scheduledSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.scheduledSources.clear();
    this.scheduledAudioClips.clear();
    this.activePlaybackNotes = [];
  }

  private stopTimersAndAudio(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopScheduledAudio();
    for (const handle of this.liveVoices.values()) {
      try {
        handle.stop(this.ctx?.currentTime);
      } catch {
        // Ignore
      }
    }
    this.liveVoices.clear();
  }

  public dispose(): void {
    this.stopTimersAndAudio();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const audioEngine = new DawAudioEngine();
