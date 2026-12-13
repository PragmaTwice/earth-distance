/**
 * Lightweight, zero-asset procedural Web Audio soundscape & UI SFX.
 * Strictly opt-in (starts muted until user toggles audio on).
 */
export class CosmosSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private rumbleGain: GainNode | null = null;
  private enabled = false;

  public toggle(): boolean {
    if (!this.enabled) {
      this.start();
    } else {
      this.stop();
    }
    return this.enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private start(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.0;
        this.masterGain.connect(this.ctx.destination);

        // Warm space harmonic drone (C2 + G2 soft sine/triangle)
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 260;
        filter.connect(this.masterGain);

        this.droneOsc1 = this.ctx.createOscillator();
        this.droneOsc1.type = 'sine';
        this.droneOsc1.frequency.value = 65.41; // C2
        const g1 = this.ctx.createGain();
        g1.gain.value = 0.16;
        this.droneOsc1.connect(g1).connect(filter);
        this.droneOsc1.start();

        this.droneOsc2 = this.ctx.createOscillator();
        this.droneOsc2.type = 'triangle';
        this.droneOsc2.frequency.value = 98.0; // G2
        const g2 = this.ctx.createGain();
        g2.gain.value = 0.07;
        this.droneOsc2.connect(g2).connect(filter);
        this.droneOsc2.start();

        // Low seismic / tidal rumble channel modulated by volcanic/tidal extremity
        const rumbleOsc = this.ctx.createOscillator();
        rumbleOsc.type = 'sawtooth';
        rumbleOsc.frequency.value = 42;
        const rumbleFilter = this.ctx.createBiquadFilter();
        rumbleFilter.type = 'lowpass';
        rumbleFilter.frequency.value = 95;
        this.rumbleGain = this.ctx.createGain();
        this.rumbleGain.gain.value = 0.0;
        rumbleOsc.connect(rumbleFilter).connect(this.rumbleGain).connect(this.masterGain);
        rumbleOsc.start();
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.masterGain.gain.linearRampToValueAtTime(0.32, this.ctx.currentTime + 0.6);
      }
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  private stop(): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0.0, this.ctx.currentTime + 0.35);
    }
    this.enabled = false;
  }

  public updateAmbience(extremity: number): void {
    if (!this.enabled || !this.ctx || !this.rumbleGain) return;
    const clamped = Math.max(0, Math.min(1, extremity));
    this.rumbleGain.gain.setTargetAtTime(clamped * 0.14, this.ctx.currentTime, 0.25);
  }

  public playMissionComplete(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = now + idx * 0.11;
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.18, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.7);
    });
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
