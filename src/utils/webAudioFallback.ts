/**
 * Studio-grade Web Audio API fallback synthesizer for Hero A/B Voice Comparator.
 * Activates automatically when real MP3 files in /public/audio/ are not yet present,
 * producing realistic rhythmic vocal-formant cadence waves and live waveform bars.
 */

export interface SynthEngineOptions {
  baseFreq: number;
  cadenceHz: number;
  isAiChannel: boolean;
}

export class StudioAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private isRunning = false;

  start(options: SynthEngineOptions): void {
    this.stop();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.12);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        options.isAiChannel ? options.baseFreq * 3.1 : options.baseFreq * 2.8,
        ctx.currentTime
      );
      filter.Q.setValueAtTime(options.isAiChannel ? 2.4 : 2.0, ctx.currentTime);

      const oscPrimary = ctx.createOscillator();
      oscPrimary.type = 'triangle';
      oscPrimary.frequency.setValueAtTime(options.baseFreq, ctx.currentTime);

      const oscHarmonic = ctx.createOscillator();
      oscHarmonic.type = 'sine';
      oscHarmonic.frequency.setValueAtTime(options.baseFreq * 1.5, ctx.currentTime);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.32, ctx.currentTime);

      // Cadence LFO modulating filter cutoff to emulate Vietnamese speech syllable rhythm
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(options.cadenceHz, ctx.currentTime);

      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(140, ctx.currentTime);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;

      oscPrimary.connect(filter);
      oscHarmonic.connect(harmonicGain);
      harmonicGain.connect(filter);

      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      filter.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      oscPrimary.start();
      oscHarmonic.start();
      lfo.start();

      this.masterGain = masterGain;
      this.oscPrimary = oscPrimary;
      this.oscHarmonic = oscHarmonic;
      this.filter = filter;
      this.lfo = lfo;
      this.lfoGain = lfoGain;
      this.analyser = analyser;
      this.isRunning = true;
    } catch {
      this.isRunning = false;
    }
  }

  updateChannel(options: SynthEngineOptions): void {
    if (!this.isRunning || !this.ctx || !this.oscPrimary || !this.oscHarmonic || !this.filter) {
      return;
    }
    const now = this.ctx.currentTime;
    this.oscPrimary.frequency.setTargetAtTime(options.baseFreq, now, 0.04);
    this.oscHarmonic.frequency.setTargetAtTime(options.baseFreq * 1.5, now, 0.04);
    this.filter.frequency.setTargetAtTime(
      options.isAiChannel ? options.baseFreq * 3.1 : options.baseFreq * 2.8,
      now,
      0.04
    );
  }

  getWaveformBars(barCount: number, elapsedSec: number, isAi: boolean): number[] {
    if (this.isRunning && this.analyser) {
      const freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.analyser.getByteFrequencyData(freqData);
      const hasSignal = freqData.some((v) => v > 4);
      if (hasSignal) {
        return Array.from({ length: barCount }, (_, idx) => {
          const sample = freqData[idx % freqData.length] / 255;
          const speechEnvelope =
            0.35 + 0.65 * Math.abs(Math.sin(elapsedSec * 4.2 + idx * 0.45));
          return Math.max(0.14, Math.min(1, sample * 0.7 + speechEnvelope * 0.55));
        });
      }
    }

    // Deterministic animated speech cadence fallback if AudioContext is suspended
    const phaseShift = isAi ? 0.55 : 0;
    return Array.from({ length: barCount }, (_, idx) => {
      const wave1 = Math.sin(elapsedSec * 5.2 + idx * 0.42 + phaseShift);
      const wave2 = Math.cos(elapsedSec * 2.9 - idx * 0.27);
      const pauseGate = Math.sin(elapsedSec * 1.35) > -0.78 ? 1 : 0.22;
      const val = (0.48 + 0.34 * wave1 + 0.18 * wave2) * pauseGate;
      return Math.max(0.12, Math.min(1, val));
    });
  }

  stop(): void {
    this.isRunning = false;
    try {
      this.oscPrimary?.stop();
      this.oscHarmonic?.stop();
      this.lfo?.stop();
      this.oscPrimary?.disconnect();
      this.oscHarmonic?.disconnect();
      this.lfo?.disconnect();
      this.lfoGain?.disconnect();
      this.filter?.disconnect();
      this.masterGain?.disconnect();
      this.analyser?.disconnect();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // Ignore already stopped audio nodes
    }
    this.ctx = null;
    this.masterGain = null;
    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.filter = null;
    this.lfo = null;
    this.lfoGain = null;
    this.analyser = null;
  }
}
