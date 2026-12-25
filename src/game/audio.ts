import { POLICE_BUSTED_CLIP, POLICE_WARNING_CLIPS } from "./constants";
import { EXHAUST_UPGRADES } from "./tuning";
import { UpgradeLevel } from "./types";

// Procedural Web Audio synthesizer for RacingGoo
// Zero external asset downloads, safely unlocked on first user gesture.
export class RacingAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineHarmOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private subGain: GainNode | null = null;
  private turboGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private bassBoost: BiquadFilterNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private exhaustLevel: UpgradeLevel = 1;
  private muted = false;
  private initialized = false;
  private revActiveUntil = 0;

  // Dual-tone sports car horn nodes
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private hornActive = false;
  private hornStartedAt = 0;
  private lastHornStopAt = 0;
  private hornStopTimer: number | null = null;

  // Police bi-bu-bi-bu siren nodes
  private sirenOsc: OscillatorNode | null = null;
  private sirenSubOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenActive = false;
  private sirenPhase = 0;
  private sirenLastTick = 0;

  // Real native Uzbek YPX voice clip buffers & megaphone playback state
  private policeVoiceRawBuffers = new Map<string, ArrayBuffer>();
  private policeVoiceBuffers = new Map<string, AudioBuffer>();
  private policeVoicePreloadStarted = false;
  private policeVoiceSource: AudioBufferSourceNode | null = null;
  private policeVoicePlaying = false;
  private policeVoiceEndTimer: number | null = null;

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    if (amount <= 0) {
      for (let i = 0; i < samples; i++) {
        curve[i] = (i * 2) / (samples - 1) - 1;
      }
      return curve;
    }
    const k = amount * 1.15;
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  public unlock(): void {
    if (this.initialized || typeof window === "undefined") {
      if (this.ctx && this.ctx.state === "suspended" && !this.muted) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.initialized = true;

      // Multi-stage V12 + sport exhaust signal chain
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.subGain = this.ctx.createGain();
      this.subGain.gain.value = 0.35;

      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;

      this.shaper = this.ctx.createWaveShaper();
      this.shaper.curve = this.makeDistortionCurve(0);
      this.shaper.oversample = "2x";

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 260;
      this.engineFilter.Q.value = 2.2;

      this.bassBoost = this.ctx.createBiquadFilter();
      this.bassBoost.type = "lowshelf";
      this.bassBoost.frequency.value = 110;
      this.bassBoost.gain.value = 0;

      // Primary V12 sawtooth voice
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 65;

      // Slightly detuned harmonic growl voice
      this.engineHarmOsc = this.ctx.createOscillator();
      this.engineHarmOsc.type = "sawtooth";
      this.engineHarmOsc.frequency.value = 97.5;
      const harmGain = this.ctx.createGain();
      harmGain.gain.value = 0.32;

      // Deep exhaust sub-bass rumble
      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = "triangle";
      this.engineSubOsc.frequency.value = 32.5;

      // Turbo / Nitro high whine
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = "sine";
      this.turboOsc.frequency.value = 540;

      this.engineOsc.connect(this.shaper);
      this.engineHarmOsc.connect(harmGain);
      harmGain.connect(this.shaper);
      this.engineSubOsc.connect(this.subGain);
      this.subGain.connect(this.shaper);

      this.shaper.connect(this.engineFilter);
      this.engineFilter.connect(this.bassBoost);
      this.bassBoost.connect(this.engineGain);

      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.engineGain);

      this.engineGain.connect(this.ctx.destination);

      this.engineOsc.start();
      this.engineHarmOsc.start();
      this.engineSubOsc.start();
      this.turboOsc.start();

      this.setExhaustLevel(this.exhaustLevel);
    } catch {
      // AudioContext unavailable in restricted environments
    }
  }

  public setExhaustLevel(level: UpgradeLevel): void {
    this.exhaustLevel = level;
    const spec = EXHAUST_UPGRADES[level];
    if (!this.ctx || !this.shaper || !this.bassBoost || !this.subGain) return;
    const now = this.ctx.currentTime;
    this.shaper.curve = this.makeDistortionCurve(spec.distortionAmount);
    this.bassBoost.gain.setTargetAtTime(spec.bassGainDb, now, 0.06);
    this.subGain.gain.setTargetAtTime(spec.subMix, now, 0.06);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      this.engineGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.sirenGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      if (this.hornActive) this.forceStopHorn();
      this.cancelPoliceWarning();
    }
  }

  public isHornActive(): boolean {
    return this.hornActive;
  }

  /**
   * Starts a rich, dual-tone European sports car horn (~410 Hz + ~512 Hz, major third).
   * Safe against spam/distortion and respects mute state.
   */
  public startHorn(): boolean {
    if (this.hornActive) return false;
    const nowMs = performance.now();
    // Brief cooldown prevents rapid clicking from clipping/distorting audio
    if (nowMs - this.lastHornStopAt < 120) return false;

    this.unlock();
    this.hornActive = true;
    this.hornStartedAt = nowMs;

    if (this.hornStopTimer !== null) {
      window.clearTimeout(this.hornStopTimer);
      this.hornStopTimer = null;
    }

    if (this.muted || !this.ctx) return true;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(1.1, now);

    const hornGain = this.ctx.createGain();
    hornGain.gain.setValueAtTime(0.0001, now);
    // Crisp realistic air-horn attack envelope
    hornGain.gain.linearRampToValueAtTime(0.11, now + 0.024);
    hornGain.gain.setTargetAtTime(0.095, now + 0.03, 0.04);

    // Classic dual-tone F4/A4-like sports car horn pair with slight warmth detune
    const oscA = this.ctx.createOscillator();
    oscA.type = "sawtooth";
    oscA.frequency.setValueAtTime(412, now);

    const oscB = this.ctx.createOscillator();
    oscB.type = "sawtooth";
    oscB.frequency.setValueAtTime(516, now);

    // Subtle second filter peak for resonant horn bell character
    const bellFilter = this.ctx.createBiquadFilter();
    bellFilter.type = "peaking";
    bellFilter.frequency.setValueAtTime(980, now);
    bellFilter.Q.setValueAtTime(1.8, now);
    bellFilter.gain.setValueAtTime(3.5, now);

    oscA.connect(bellFilter);
    oscB.connect(bellFilter);
    bellFilter.connect(filter);
    filter.connect(hornGain);
    hornGain.connect(this.ctx.destination);

    oscA.start(now);
    oscB.start(now);

    this.hornOscA = oscA;
    this.hornOscB = oscB;
    this.hornGain = hornGain;
    return true;
  }

  public stopHorn(): void {
    if (!this.hornActive) return;
    const elapsed = performance.now() - this.hornStartedAt;
    const minHonkMs = 190; // Guarantee a crisp, satisfying short honk on quick taps
    if (elapsed < minHonkMs) {
      if (this.hornStopTimer === null) {
        this.hornStopTimer = window.setTimeout(() => {
          this.hornStopTimer = null;
          this.forceStopHorn();
        }, minHonkMs - elapsed);
      }
      return;
    }
    this.forceStopHorn();
  }

  private forceStopHorn(): void {
    if (this.hornStopTimer !== null) {
      window.clearTimeout(this.hornStopTimer);
      this.hornStopTimer = null;
    }
    this.hornActive = false;
    this.lastHornStopAt = performance.now();

    const ctx = this.ctx;
    const oscA = this.hornOscA;
    const oscB = this.hornOscB;
    const gain = this.hornGain;
    this.hornOscA = null;
    this.hornOscB = null;
    this.hornGain = null;

    if (!ctx || !gain || !oscA || !oscB) return;
    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      oscA.stop(now + 0.065);
      oscB.stop(now + 0.065);
    } catch {
      // already stopped
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateEngine(speedRatio: number, isPlaying: boolean, isNitro: boolean): void {
    if (
      !this.ctx ||
      !this.engineGain ||
      !this.engineOsc ||
      !this.engineHarmOsc ||
      !this.engineSubOsc ||
      !this.engineFilter ||
      !this.turboOsc ||
      !this.turboGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    // Do not stomp on an active menu rev blip
    if (!isPlaying && performance.now() < this.revActiveUntil) {
      return;
    }

    if (this.ctx.state === "suspended" && isPlaying && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
    if (this.muted || !isPlaying) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.12);
      this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const spec = EXHAUST_UPGRADES[this.exhaustLevel];
    const clampedRatio = Math.max(0, Math.min(1, speedRatio));
    const isIdling = clampedRatio < 0.02 && !isNitro;
    const baseFreq = (isIdling ? 46 : 56 + clampedRatio * 155) + (isNitro ? 46 : 0);
    const harmRatio = this.exhaustLevel >= 3 ? 1.505 : 1.5;

    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.engineHarmOsc.frequency.setTargetAtTime(baseFreq * harmRatio, now, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.08);

    const cutoff = (isIdling ? 190 : 280 + clampedRatio * 780) + spec.filterBoostHz * (isIdling ? 0.35 : 1) + (isNitro ? 620 : 0);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.09);
    this.engineFilter.Q.setTargetAtTime(1.8 + this.exhaustLevel * 0.65, now, 0.08);

    const targetVol = (isNitro ? 0.052 : isIdling ? 0.014 : 0.024 + clampedRatio * 0.02) * spec.volumeMultiplier;
    this.engineGain.gain.setTargetAtTime(Math.min(0.14, targetVol), now, 0.09);

    // Subtle sharp turbo spool / nitro whine at higher exhaust levels or nitro
    const turboFreq = 520 + clampedRatio * 980 + (isNitro ? 540 : 0);
    this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.06);
    const turboVol = isNitro
      ? 0.16 + spec.turboWhineMix * 0.45
      : spec.turboWhineMix * clampedRatio * 0.35;
    this.turboGain.gain.setTargetAtTime(turboVol, now, 0.07);
  }

  /** Plays a punchy rev blip in the Tuning menu, tuned to the selected exhaust level */
  public revEngine(level: UpgradeLevel): void {
    this.unlock();
    this.setExhaustLevel(level);
    if (this.muted || !this.ctx || !this.engineGain || !this.engineOsc || !this.engineHarmOsc || !this.engineSubOsc || !this.engineFilter || !this.turboOsc || !this.turboGain) {
      return;
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    const spec = EXHAUST_UPGRADES[level];
    const now = this.ctx.currentTime;
    const peakFreq = 210 + level * 42;
    const idleFreq = 58;
    const dur = 1.45;
    this.revActiveUntil = performance.now() + dur * 1000;

    // Cancel prior ramps smoothly
    this.engineOsc.frequency.cancelScheduledValues(now);
    this.engineHarmOsc.frequency.cancelScheduledValues(now);
    this.engineSubOsc.frequency.cancelScheduledValues(now);
    this.engineFilter.frequency.cancelScheduledValues(now);
    this.engineGain.gain.cancelScheduledValues(now);
    this.turboOsc.frequency.cancelScheduledValues(now);
    this.turboGain.gain.cancelScheduledValues(now);

    // Throttle stab → scream → brief hold → dramatic deceleration burble
    const rampUp = 0.28;
    const holdEnd = 0.56;
    const dropEnd = 1.25;

    this.engineOsc.frequency.setValueAtTime(idleFreq, now);
    this.engineOsc.frequency.exponentialRampToValueAtTime(peakFreq, now + rampUp);
    this.engineOsc.frequency.exponentialRampToValueAtTime(peakFreq * 0.96, now + holdEnd);
    this.engineOsc.frequency.exponentialRampToValueAtTime(idleFreq * 1.1, now + dropEnd);

    this.engineHarmOsc.frequency.setValueAtTime(idleFreq * 1.5, now);
    this.engineHarmOsc.frequency.exponentialRampToValueAtTime(peakFreq * 1.505, now + rampUp);
    this.engineHarmOsc.frequency.exponentialRampToValueAtTime(peakFreq * 1.44, now + holdEnd);
    this.engineHarmOsc.frequency.exponentialRampToValueAtTime(idleFreq * 1.65, now + dropEnd);

    this.engineSubOsc.frequency.setValueAtTime(idleFreq * 0.5, now);
    this.engineSubOsc.frequency.exponentialRampToValueAtTime(peakFreq * 0.5, now + rampUp);
    this.engineSubOsc.frequency.exponentialRampToValueAtTime(peakFreq * 0.48, now + holdEnd);
    this.engineSubOsc.frequency.exponentialRampToValueAtTime(idleFreq * 0.55, now + dropEnd);

    const peakFilter = 1200 + spec.filterBoostHz * 2.1;
    this.engineFilter.frequency.setValueAtTime(340, now);
    this.engineFilter.frequency.exponentialRampToValueAtTime(peakFilter, now + rampUp);
    this.engineFilter.frequency.exponentialRampToValueAtTime(peakFilter * 0.85, now + holdEnd);
    this.engineFilter.frequency.exponentialRampToValueAtTime(280, now + dropEnd);

    const peakGain = Math.min(0.18, 0.085 * spec.volumeMultiplier);
    this.engineGain.gain.setValueAtTime(0.015, now);
    this.engineGain.gain.linearRampToValueAtTime(peakGain, now + 0.08);
    this.engineGain.gain.setValueAtTime(peakGain * 0.95, now + holdEnd);
    this.engineGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    // Turbo spool whine on Sport/Pro/Monster
    if (spec.turboWhineMix > 0) {
      this.turboOsc.frequency.setValueAtTime(620, now);
      this.turboOsc.frequency.exponentialRampToValueAtTime(1750 + level * 220, now + rampUp + 0.05);
      this.turboOsc.frequency.exponentialRampToValueAtTime(520, now + dropEnd);
      this.turboGain.gain.setValueAtTime(0.001, now);
      this.turboGain.gain.linearRampToValueAtTime(spec.turboWhineMix * 0.6, now + rampUp);
      this.turboGain.gain.exponentialRampToValueAtTime(0.001, now + dropEnd);
    }

    // Deceleration exhaust pop-bang crackles on higher levels
    for (let i = 0; i < spec.backfirePops; i++) {
      const popTime = now + holdEnd + 0.07 + i * 0.14 + Math.random() * 0.03;
      this.playExhaustPop(popTime, 0.1 + level * 0.035);
    }
  }

  private playExhaustPop(startTime: number, volume: number): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.09);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.16));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(320 + Math.random() * 180, startTime);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.09);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + 0.1);
  }

  public playNearMiss(combo: number): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    const pitch = Math.min(880, 440 + combo * 65);
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.48, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playCrash(): void {
    // Immediately cut any active horn & drop engine RPM to simulate stall
    this.forceStopHorn();
    if (this.ctx && this.engineGain && this.engineOsc && this.engineHarmOsc && this.engineSubOsc && this.turboGain) {
      const nowStall = this.ctx.currentTime;
      this.engineOsc.frequency.cancelScheduledValues(nowStall);
      this.engineHarmOsc.frequency.cancelScheduledValues(nowStall);
      this.engineSubOsc.frequency.cancelScheduledValues(nowStall);
      this.engineGain.gain.cancelScheduledValues(nowStall);
      this.engineOsc.frequency.exponentialRampToValueAtTime(34, nowStall + 0.55);
      this.engineHarmOsc.frequency.exponentialRampToValueAtTime(51, nowStall + 0.55);
      this.engineSubOsc.frequency.exponentialRampToValueAtTime(18, nowStall + 0.55);
      this.engineGain.gain.setTargetAtTime(0, nowStall + 0.08, 0.14);
      this.turboGain.gain.setTargetAtTime(0, nowStall, 0.06);
    }

    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Layer 1: Heavy low-end metallic thud/boom (low-pass noise + sub drop)
    const thudLen = Math.floor(this.ctx.sampleRate * 0.55);
    const thudBuf = this.ctx.createBuffer(1, thudLen, this.ctx.sampleRate);
    const thudData = thudBuf.getChannelData(0);
    for (let i = 0; i < thudLen; i++) {
      thudData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (thudLen * 0.24));
    }
    const thudSrc = this.ctx.createBufferSource();
    thudSrc.buffer = thudBuf;
    const thudFilter = this.ctx.createBiquadFilter();
    thudFilter.type = "lowpass";
    thudFilter.frequency.setValueAtTime(520, now);
    thudFilter.frequency.exponentialRampToValueAtTime(95, now + 0.5);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.32, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    thudSrc.connect(thudFilter);
    thudFilter.connect(thudGain);
    thudGain.connect(this.ctx.destination);
    thudSrc.start(now);

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.36);
    subGain.gain.setValueAtTime(0.34, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    sub.connect(subGain);
    subGain.connect(this.ctx.destination);
    sub.start(now);
    sub.stop(now + 0.4);

    // Layer 2: Crisp metallic crunch & body-scrape burst (resonant bandpass noise)
    const crunchLen = Math.floor(this.ctx.sampleRate * 0.42);
    const crunchBuf = this.ctx.createBuffer(1, crunchLen, this.ctx.sampleRate);
    const crunchData = crunchBuf.getChannelData(0);
    for (let i = 0; i < crunchLen; i++) {
      const env = Math.exp(-i / (crunchLen * 0.2));
      const grit = (i % 17 < 4 ? 1.35 : 0.78);
      crunchData[i] = (Math.random() * 2 - 1) * env * grit;
    }
    const crunchSrc = this.ctx.createBufferSource();
    crunchSrc.buffer = crunchBuf;
    const crunchFilter = this.ctx.createBiquadFilter();
    crunchFilter.type = "bandpass";
    crunchFilter.frequency.setValueAtTime(1450, now);
    crunchFilter.frequency.exponentialRampToValueAtTime(480, now + 0.38);
    crunchFilter.Q.value = 1.9;
    const crunchGain = this.ctx.createGain();
    crunchGain.gain.setValueAtTime(0.26, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    crunchSrc.connect(crunchFilter);
    crunchFilter.connect(crunchGain);
    crunchGain.connect(this.ctx.destination);
    crunchSrc.start(now);

    // Layer 3: Subtle brief tire screech / skid tail as both cars slide sideways
    const skidDelay = 0.08;
    const skidLen = Math.floor(this.ctx.sampleRate * 1.05);
    const skidBuf = this.ctx.createBuffer(1, skidLen, this.ctx.sampleRate);
    const skidData = skidBuf.getChannelData(0);
    for (let i = 0; i < skidLen; i++) {
      const t = i / skidLen;
      const env = Math.sin(Math.min(1, t * 5) * (Math.PI / 2)) * Math.exp(-t * 2.4);
      skidData[i] = (Math.random() * 2 - 1) * env;
    }
    const skidSrc = this.ctx.createBufferSource();
    skidSrc.buffer = skidBuf;
    const skidFilter = this.ctx.createBiquadFilter();
    skidFilter.type = "bandpass";
    skidFilter.frequency.setValueAtTime(2150, now + skidDelay);
    skidFilter.frequency.exponentialRampToValueAtTime(1320, now + skidDelay + 0.95);
    skidFilter.Q.value = 7.5;
    const skidGain = this.ctx.createGain();
    skidGain.gain.setValueAtTime(0.001, now + skidDelay);
    skidGain.gain.linearRampToValueAtTime(0.095, now + skidDelay + 0.09);
    skidGain.gain.exponentialRampToValueAtTime(0.001, now + skidDelay + 1.02);
    skidSrc.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(this.ctx.destination);
    skidSrc.start(now + skidDelay);
  }

  /** Subtle metallic clank + scrape when a spinning traffic car slams into a highway guardrail */
  public playGuardrailBounce(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const len = Math.floor(this.ctx.sampleRate * 0.22);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.18));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.2);
    filter.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);

    const ring = this.ctx.createOscillator();
    const ringGain = this.ctx.createGain();
    ring.type = "triangle";
    ring.frequency.setValueAtTime(240, now);
    ring.frequency.exponentialRampToValueAtTime(115, now + 0.16);
    ringGain.gain.setValueAtTime(0.12, now);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    ring.connect(ringGain);
    ringGain.connect(this.ctx.destination);
    ring.start(now);
    ring.stop(now + 0.18);
  }

  /** Race countdown beep: crisp lower tone for 3/2/1, bright high chord on KETDIK! */
  public playCountdownBeep(isGo: boolean): void {
    this.unlock();
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;

    if (isGo) {
      const freqs = [880, 1318.5];
      freqs.forEach((f, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.08, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.44);
      });
    } else {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    }
  }

  /** Bright celebratory ascending chime on winning a 1 vs 1 race */
  public playVictoryChime(): void {
    this.unlock();
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const t = now + i * 0.095;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  /** Subtle descending tone when rival crosses finish line first */
  public playDefeatTone(): void {
    this.unlock();
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const notes = [392, 311.13];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const t = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /** Crisp brief metallic bump when rubbing doors with the rival car */
  public playBumpSpark(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.11);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1180, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.1);
    filter.Q.value = 2.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);

    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = "triangle";
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(68, now + 0.09);
    thumpGain.gain.setValueAtTime(0.14, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thump.connect(thumpGain);
    thumpGain.connect(this.ctx.destination);
    thump.start(now);
    thump.stop(now + 0.11);
  }

  /** Starts the rhythmic dual-tone YPX "bi-bu, bi-bu" police siren */
  public startPoliceSiren(): void {
    if (this.sirenActive) return;
    this.unlock();
    this.sirenActive = true;
    this.sirenPhase = 0;
    this.sirenLastTick = performance.now();

    if (!this.ctx) return;
    if (this.ctx.state === "suspended" && !this.muted) {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1060, now);
    filter.Q.setValueAtTime(1.35, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);

    const osc = this.ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(660, now);

    const subOsc = this.ctx.createOscillator();
    subOsc.type = "triangle";
    subOsc.frequency.setValueAtTime(330, now);
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.35;

    osc.connect(filter);
    subOsc.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    subOsc.start(now);

    this.sirenOsc = osc;
    this.sirenSubOsc = subOsc;
    this.sirenFilter = filter;
    this.sirenGain = gain;
  }

  /** Updates siren pitch ("bi-bu, bi-bu" hi-lo pattern) and distance-scaled volume */
  public updatePoliceSiren(distanceM: number, active: boolean, idleMode = false): void {
    if (!this.sirenActive || !this.ctx || !this.sirenGain || !this.sirenOsc || !this.sirenSubOsc || !this.sirenFilter) {
      return;
    }
    const nowMs = performance.now();
    const dt = Math.min(0.1, Math.max(0, (nowMs - this.sirenLastTick) / 1000));
    this.sirenLastTick = nowMs;
    const now = this.ctx.currentTime;

    if (!active || this.muted) {
      this.sirenGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    // Authentic hi-lo "bi-bu, bi-bu" cycle (~1.8 Hz full pair)
    this.sirenPhase += dt * (idleMode ? 1.55 : 2.15);
    const highTone = Math.sin(this.sirenPhase * Math.PI * 2) >= 0;
    const targetFreq = highTone ? 880 : 660;
    const smoothRate = 0.032; // snappy glide without harsh click
    this.sirenOsc.frequency.setTargetAtTime(targetFreq, now, smoothRate);
    this.sirenSubOsc.frequency.setTargetAtTime(targetFreq * 0.5, now, smoothRate);
    this.sirenFilter.frequency.setTargetAtTime(highTone ? 1180 : 920, now, smoothRate);

    // Distance attenuation: loud when close on bumper, softer when far behind
    // Auto-duck siren down to ~27% while Uzbek police megaphone voice is speaking!
    const closeness = Math.max(0.18, Math.min(1, 1 - (distanceM - 8) / 72));
    const duckFactor = this.policeVoicePlaying ? 0.27 : 1.0;
    const targetVol = (idleMode ? 0.028 : 0.068 * closeness) * duckFactor;
    this.sirenGain.gain.setTargetAtTime(targetVol, now, this.policeVoicePlaying ? 0.06 : 0.14);
  }

  public stopPoliceSiren(): void {
    this.sirenActive = false;
    const ctx = this.ctx;
    const osc = this.sirenOsc;
    const subOsc = this.sirenSubOsc;
    const gain = this.sirenGain;
    this.sirenOsc = null;
    this.sirenSubOsc = null;
    this.sirenGain = null;
    this.sirenFilter = null;
    if (!ctx || !gain || !osc || !subOsc) return;
    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.04);
      osc.stop(now + 0.12);
      subOsc.stop(now + 0.12);
    } catch {
      // already stopped
    }
  }

  /** Preload & decode all 4 native Uzbek YPX MP3 voice clips (safe & offline-ready in public/audio/) */
  public preloadPoliceVoiceClips(): void {
    if (typeof window === "undefined") return;
    const urls = [...POLICE_WARNING_CLIPS.map((c) => c.url), POLICE_BUSTED_CLIP.url];

    // If raw buffers were already fetched before AudioContext unlocked, decode them now
    if (this.ctx) {
      for (const url of urls) {
        if (!this.policeVoiceBuffers.has(url) && this.policeVoiceRawBuffers.has(url)) {
          this.decodeRawVoiceClip(url, this.policeVoiceRawBuffers.get(url)!);
        }
      }
    }

    if (this.policeVoicePreloadStarted) return;
    this.policeVoicePreloadStarted = true;

    for (const url of urls) {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => {
          if (!buf) return;
          this.policeVoiceRawBuffers.set(url, buf);
          this.decodeRawVoiceClip(url, buf);
        })
        .catch(() => {
          // Graceful no-op; radio click + subtitle still work offline
        });
    }
  }

  private decodeRawVoiceClip(url: string, raw: ArrayBuffer): void {
    if (!this.ctx || this.policeVoiceBuffers.has(url)) return;
    try {
      const copy = raw.slice(0);
      this.ctx.decodeAudioData(
        copy,
        (decoded) => {
          this.policeVoiceBuffers.set(url, decoded);
        },
        () => {
          // ignore decode error cleanly
        }
      );
    } catch {
      // ignore decode error cleanly
    }
  }

  /** Plays a crisp police radio squelch/mic-click burst (~90ms start or ~55ms end) */
  private playRadioClick(startTime: number, duration = 0.09, volume = 0.085): void {
    if (!this.ctx || this.muted) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.48));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1950, startTime);
    bp.Q.value = 1.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.ctx.destination);
    src.start(startTime);

    const chirp = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chirp.type = "sine";
    chirp.frequency.setValueAtTime(duration > 0.07 ? 1520 : 1180, startTime);
    chirp.frequency.exponentialRampToValueAtTime(duration > 0.07 ? 1140 : 920, startTime + 0.055);
    cg.gain.setValueAtTime(volume * 0.55, startTime);
    cg.gain.exponentialRampToValueAtTime(0.001, startTime + 0.065);
    chirp.connect(cg);
    cg.connect(this.ctx.destination);
    chirp.start(startTime);
    chirp.stop(startTime + 0.07);
  }

  /** Plays a decoded Uzbek voice AudioBuffer through a realistic YPX megaphone/radio filter chain */
  private playPoliceClip(url: string): void {
    this.unlock();
    this.preloadPoliceVoiceClips();
    this.cancelPoliceWarning();
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    // Start squelch / mic-click
    this.playRadioClick(now, 0.09, 0.09);

    const buffer = this.policeVoiceBuffers.get(url);
    if (!buffer) {
      // Never fall back to garbled non-Uzbek speechSynthesis; radio click + HUD subtitle only
      return;
    }

    // Authentic, super-intelligible YPX patrol car megaphone filter chain
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(320, now);
    hp.Q.setValueAtTime(0.7, now);

    const peak = this.ctx.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.setValueAtTime(2000, now);
    peak.Q.setValueAtTime(1.25, now);
    peak.gain.setValueAtTime(4.5, now);

    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(4200, now);
    lp.Q.setValueAtTime(0.7, now);

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-20, now);
    comp.knee.setValueAtTime(12, now);
    comp.ratio.setValueAtTime(6, now);
    comp.attack.setValueAtTime(0.005, now);
    comp.release.setValueAtTime(0.14, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(1.18, now);

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(hp);
    hp.connect(peak);
    peak.connect(lp);
    lp.connect(comp);
    comp.connect(gain);
    gain.connect(this.ctx.destination);

    this.policeVoiceSource = src;
    this.policeVoicePlaying = true;

    const voiceStart = now + 0.075;
    src.start(voiceStart);

    // Clear ducking & play subtle closing mic-click right after voice finishes
    const totalMs = Math.ceil((buffer.duration + 0.1) * 1000);
    src.onended = () => {
      if (this.policeVoiceSource === src) {
        this.policeVoiceSource = null;
        this.policeVoicePlaying = false;
      }
    };
    this.policeVoiceEndTimer = window.setTimeout(() => {
      this.policeVoiceEndTimer = null;
      if (this.ctx && !this.muted) {
        this.playRadioClick(this.ctx.currentTime, 0.055, 0.05);
      }
      this.policeVoicePlaying = false;
    }, totalMs);
  }

  /** Plays warning clip 1–3 via YPX megaphone filter & returns the exact matching Uzbek subtitle */
  public playPoliceWarning(index = 0): string {
    const clip = POLICE_WARNING_CLIPS[Math.abs(index) % POLICE_WARNING_CLIPS.length];
    this.playPoliceClip(clip.url);
    return clip.text;
  }

  /** Plays the native Uzbek arrest line & returns its exact subtitle */
  public playPoliceBusted(): string {
    this.playPoliceClip(POLICE_BUSTED_CLIP.url);
    return POLICE_BUSTED_CLIP.text;
  }

  public cancelPoliceWarning(): void {
    if (this.policeVoiceEndTimer !== null) {
      window.clearTimeout(this.policeVoiceEndTimer);
      this.policeVoiceEndTimer = null;
    }
    this.policeVoicePlaying = false;
    if (this.policeVoiceSource) {
      try {
        this.policeVoiceSource.onended = null;
        this.policeVoiceSource.stop();
      } catch {
        // already stopped
      }
      this.policeVoiceSource = null;
    }
  }

  public dispose(): void {
    this.stopPoliceSiren();
    this.cancelPoliceWarning();
    this.forceStopHorn();
    try {
      this.engineOsc?.stop();
      this.engineHarmOsc?.stop();
      this.engineSubOsc?.stop();
      this.turboOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
