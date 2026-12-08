// Procedural Web Audio ambient synthesizer — strictly user-initiated, OFF by default.

interface AmbientNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  oscillators: OscillatorNode[];
}

class AmbientSoundEngine {
  private nodes: AmbientNodes | null = null;

  public start(): boolean {
    if (this.nodes) {
      if (this.nodes.ctx.state === 'suspended') {
        void this.nodes.ctx.resume();
      }
      this.nodes.masterGain.gain.setTargetAtTime(0.055, this.nodes.ctx.currentTime, 0.4);
      return true;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return false;
    }

    const ctx = new AudioCtx();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.8;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 1.1);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Subtle deep harmonic pad (D2, A2, E3)
    const freqs = [73.42, 110.0, 164.81];
    const oscillators: OscillatorNode[] = freqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      oscGain.gain.value = idx === 0 ? 0.55 : idx === 1 ? 0.25 : 0.14;
      osc.connect(oscGain);
      oscGain.connect(filter);
      osc.start();
      return osc;
    });

    this.nodes = { ctx, masterGain, oscillators };
    return true;
  }

  public stop(): void {
    if (!this.nodes) return;
    const { ctx, masterGain, oscillators } = this.nodes;
    try {
      masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.18);
      window.setTimeout(() => {
        oscillators.forEach((osc) => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // Ignore already stopped oscillators
          }
        });
        void ctx.close();
      }, 280);
    } catch {
      // Ignore cleanup errors
    }
    this.nodes = null;
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();
