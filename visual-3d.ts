/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { Analyser } from './analyser';
import {
  computeAvatarPose,
  type AvatarPose,
  type AvatarVoiceState,
} from './src/lib/companionLogic';

interface AmbientParticle {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  alpha: number;
}

/**
 * Real-time speaking Virtual AI Friend Avatar driven by live input/output audio FFT bands.
 * Retains the <gdm-live-audio-visuals-3d> custom element tag for drop-in compatibility.
 */
@customElement('gdm-live-audio-visuals-3d')
export class GdmLiveAudioVisuals3D extends LitElement {
  private inputAnalyser: Analyser | null = null;
  private outputAnalyser: Analyser | null = null;
  private canvas!: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private frameId = 0;
  private disposed = false;
  private startTime = performance.now();
  private lastBlinkCheck = 0;
  private blinkStart = -1;
  private nextBlinkDelay = 3200;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private particles: AmbientParticle[] = [];
  private onResizeBound = () => {};

  private pose: AvatarPose = {
    mouthOpen: 0,
    mouthWidth: 0.96,
    mouthRound: 0.12,
    smile: 0.38,
    browLift: 0.05,
    blink: 0,
    eyeGazeX: 0,
    eyeGazeY: 0,
    headTiltRad: 0,
    headNodPx: 0,
    breathPx: 0,
    auraLevel: 0.22,
    earGlow: 0.25,
  };

  @property({ type: String }) avatarState: AvatarVoiceState = 'idle';
  @property({ type: String }) assistantName = 'Jarvis';

  private _outputNode: AudioNode | null = null;
  @property({ attribute: false })
  set outputNode(node: AudioNode | null) {
    this._outputNode = node;
    this.outputAnalyser = node ? new Analyser(node) : null;
  }
  get outputNode(): AudioNode | null {
    return this._outputNode;
  }

  private _inputNode: AudioNode | null = null;
  @property({ attribute: false })
  set inputNode(node: AudioNode | null) {
    this._inputNode = node;
    this.inputAnalyser = node ? new Analyser(node) : null;
  }
  get inputNode(): AudioNode | null {
    return this._inputNode;
  }

  static styles = css`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 1;
      pointer-events: none;
    }

    canvas {
      width: 100%;
      height: 100%;
      display: block;
    }
  `;

  constructor() {
    super();
    for (let i = 0; i < 34; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        r: 1 + Math.random() * 2.1,
        speed: 0.008 + Math.random() * 0.015,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.12 + Math.random() * 0.24,
      });
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
  }

  protected firstUpdated() {
    this.canvas = this.shadowRoot!.querySelector('canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d');
    this.onResizeBound = () => this.resizeCanvas();
    window.addEventListener('resize', this.onResizeBound);
    this.resizeCanvas();
    this.startTime = performance.now();
    this.lastBlinkCheck = this.startTime;
    this.tick(this.startTime);
  }

  private resizeCanvas() {
    if (!this.canvas || !this.ctx) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private sampleBands(analyser: Analyser | null): {
    bass: number;
    mid: number;
    treble: number;
    energy: number;
  } {
    if (!analyser) return { bass: 0, mid: 0, treble: 0, energy: 0 };
    analyser.update();
    const d = analyser.data;
    const len = d.length;
    if (len === 0) return { bass: 0, mid: 0, treble: 0, energy: 0 };

    const bEnd = Math.max(1, Math.floor(len * 0.25));
    const mEnd = Math.max(bEnd + 1, Math.floor(len * 0.65));

    let bassSum = 0;
    let midSum = 0;
    let trebSum = 0;
    for (let i = 0; i < bEnd; i++) bassSum += d[i];
    for (let i = bEnd; i < mEnd; i++) midSum += d[i];
    for (let i = mEnd; i < len; i++) trebSum += d[i];

    const bass = Math.min(1, bassSum / (bEnd * 255));
    const mid = Math.min(1, midSum / (Math.max(1, mEnd - bEnd) * 255));
    const treble = Math.min(1, trebSum / (Math.max(1, len - mEnd) * 255));
    const energy = Math.min(1, bass * 0.45 + mid * 0.4 + treble * 0.15);
    return { bass, mid, treble, energy };
  }

  private computeBlink(nowMs: number): number {
    if (this.blinkStart < 0 && nowMs - this.lastBlinkCheck > this.nextBlinkDelay) {
      this.blinkStart = nowMs;
      this.lastBlinkCheck = nowMs;
      this.nextBlinkDelay = 2800 + Math.random() * 2600;
    }
    if (this.blinkStart < 0) return 0;

    const elapsed = nowMs - this.blinkStart;
    const duration = 175;
    if (elapsed >= duration) {
      this.blinkStart = -1;
      return 0;
    }
    const p = elapsed / duration;
    return p < 0.45 ? p / 0.45 : (1 - p) / 0.55;
  }

  private getAccentColor(): { r: number; g: number; b: number; hex: string } {
    if (this.avatarState === 'listening') {
      return { r: 56, g: 189, b: 248, hex: '#38bdf8' };
    }
    if (this.avatarState === 'thinking') {
      return { r: 167, g: 139, b: 250, hex: '#a78bfa' };
    }
    return { r: 245, g: 158, b: 11, hex: '#f59e0b' };
  }

  private tick(nowMs: number) {
    if (this.disposed) return;
    const ctx = this.ctx;
    let active = this.avatarState !== 'idle';
    if (ctx) {
      const timeSec = (nowMs - this.startTime) / 1000;
      const out = this.sampleBands(this.outputAnalyser);
      const inp = this.sampleBands(this.inputAnalyser);
      const blink = this.computeBlink(nowMs);
      active = active || out.energy > 0.03 || inp.energy > 0.03;

      this.pose = computeAvatarPose({
        timeSec,
        state: this.avatarState,
        outBass: out.bass,
        outMid: out.mid,
        outTreble: out.treble,
        inEnergy: inp.energy,
        blink,
        prevMouthOpen: this.pose.mouthOpen,
        prevMouthWidth: this.pose.mouthWidth,
        prevMouthRound: this.pose.mouthRound,
      });

      this.canvas.setAttribute('data-avatar-state', this.avatarState);
      this.canvas.setAttribute('data-mouth-open', this.pose.mouthOpen.toFixed(2));

      this.drawScene(ctx, timeSec, out, inp);
    }

    // Active states (speaking/listening/thinking) run smoothly; idle uses lighter cadence to save CPU/battery.
    const delayMs = active ? 32 : 80;
    this.frameId = window.setTimeout(() => {
      if (!this.disposed) {
        this.frameId = requestAnimationFrame((t) => this.tick(t));
      }
    }, delayMs);
  }

  private drawScene(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    out: { bass: number; mid: number; treble: number; energy: number },
    inp: { bass: number; mid: number; treble: number; energy: number },
  ) {
    const w = this.width;
    const h = this.height;
    const accent = this.getAccentColor();
    const isMobile = w < 640;

    // Position cleanly between hero caption (~140px) and bottom dock (~115px)
    const topSafe = isMobile ? 132 : 148;
    const bottomSafe = isMobile ? 128 : 122;
    const availH = Math.max(240, h - topSafe - bottomSafe);
    const cx = w / 2;
    const cy = topSafe + availH * 0.49;
    const unit = Math.min(w * 0.34, availH * 0.42, 185);

    ctx.clearRect(0, 0, w, h);

    // 1. Studio obsidian backdrop
    const bgGrad = ctx.createRadialGradient(
      cx,
      cy - unit * 0.12,
      unit * 0.1,
      cx,
      cy,
      Math.max(w, h) * 0.78,
    );
    bgGrad.addColorStop(0, `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.09 + this.pose.auraLevel * 0.08})`);
    bgGrad.addColorStop(0.32, '#131826');
    bgGrad.addColorStop(0.75, '#0b0e15');
    bgGrad.addColorStop(1, '#07090e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Ambient floating dust motes
    for (const p of this.particles) {
      const py = (p.y - timeSec * p.speed + 10) % 1;
      const px = p.x + Math.sin(timeSec * 0.5 + p.drift) * 0.014;
      ctx.beginPath();
      ctx.arc(px * w, py * h, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${p.alpha * (0.65 + this.pose.auraLevel * 0.6)})`;
      ctx.fill();
    }

    // 3. Concentric audio-reactive studio halo & circular soundwave bars
    const ringRadius = unit * 1.18;
    const waveEnergy =
      this.avatarState === 'listening'
        ? Math.max(inp.energy, 0.16)
        : this.avatarState === 'speaking'
          ? Math.max(out.energy, 0.24)
          : this.avatarState === 'thinking'
            ? 0.2
            : 0.08;

    const haloGrad = ctx.createRadialGradient(
      cx,
      cy,
      ringRadius * 0.78,
      cx,
      cy,
      ringRadius * 1.28,
    );
    haloGrad.addColorStop(0, `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.22 + this.pose.auraLevel * 0.2})`);
    haloGrad.addColorStop(0.5, `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.06 + this.pose.auraLevel * 0.08})`);
    haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius * 1.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);

    // Outer thin studio ring
    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.22 + this.pose.auraLevel * 0.3})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner subtle ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius * 0.94, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting highlight arc when thinking
    if (this.avatarState === 'thinking') {
      ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.85)`;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, timeSec * 2.2, timeSec * 2.2 + Math.PI * 0.55);
      ctx.stroke();
    }

    // Radial voice wave ticks around circle
    const barCount = 56;
    const analyserData =
      this.avatarState === 'listening'
        ? this.inputAnalyser?.data
        : this.outputAnalyser?.data;
    for (let i = 0; i < barCount; i++) {
      const ang = (i / barCount) * Math.PI * 2 - Math.PI / 2;
      const binIdx = analyserData ? i % analyserData.length : 0;
      const fftVal = analyserData ? analyserData[binIdx] / 255 : 0;
      const wave =
        0.5 + 0.5 * Math.sin(timeSec * (this.avatarState === 'speaking' ? 10 : 3.2) + i * 0.55);
      const amp =
        (this.avatarState === 'speaking'
          ? Math.max(fftVal, 0.25 * wave) * 0.9
          : this.avatarState === 'listening'
            ? Math.max(fftVal, 0.2 * wave) * 0.8
            : waveEnergy * wave * 0.4) *
        (unit * 0.14);

      const r0 = ringRadius + 4;
      const r1 = r0 + 2 + amp;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.28 + (amp / (unit * 0.14)) * 0.65})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();

    // 4. Soft circular studio portrait frame clip so shoulders terminate gracefully
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius * 0.935, 0, Math.PI * 2);
    ctx.clip();

    // Inner portrait dark slate background
    const innerBg = ctx.createRadialGradient(
      cx - unit * 0.18,
      cy - unit * 0.3,
      unit * 0.08,
      cx,
      cy + unit * 0.1,
      ringRadius,
    );
    innerBg.addColorStop(0, '#1f293c');
    innerBg.addColorStop(0.55, '#121826');
    innerBg.addColorStop(1, '#090c14');
    ctx.fillStyle = innerBg;
    ctx.fillRect(cx - ringRadius, cy - ringRadius, ringRadius * 2, ringRadius * 2);

    // Subtle rim glow inside portrait
    const rimBack = ctx.createRadialGradient(
      cx,
      cy + unit * 0.05,
      unit * 0.25,
      cx,
      cy + unit * 0.05,
      unit * 0.95,
    );
    rimBack.addColorStop(0, `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.14 + this.pose.auraLevel * 0.16})`);
    rimBack.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rimBack;
    ctx.fillRect(cx - ringRadius, cy - ringRadius, ringRadius * 2, ringRadius * 2);

    // 5. Breathing Shoulders & Tailored Blazer
    const breathY = this.pose.breathPx * (unit / 160);
    const shY = cy + unit * 0.56 + breathY;
    this.drawShoulders(ctx, cx, shY, unit, accent);

    // 6. Neck & Collar Shadow
    this.drawNeck(ctx, cx, shY, unit);

    // 7. Articulated Head & Face
    ctx.save();
    ctx.translate(
      cx,
      cy - unit * 0.02 + this.pose.headNodPx * (unit / 160) + breathY * 0.55,
    );
    ctx.rotate(this.pose.headTiltRad);
    this.drawHead(ctx, unit, accent);
    ctx.restore();

    ctx.restore(); // end portrait circle clip
  }

  private drawShoulders(
    ctx: CanvasRenderingContext2D,
    cx: number,
    shY: number,
    u: number,
    accent: { r: number; g: number; b: number; hex: string },
  ) {
    // Inner dark-slate crew tee
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.24, shY - u * 0.06);
    ctx.quadraticCurveTo(cx, shY + u * 0.18, cx + u * 0.24, shY - u * 0.06);
    ctx.lineTo(cx + u * 0.34, shY + u * 0.55);
    ctx.lineTo(cx - u * 0.34, shY + u * 0.55);
    ctx.closePath();
    const shirtGrad = ctx.createLinearGradient(cx, shY - u * 0.05, cx, shY + u * 0.45);
    shirtGrad.addColorStop(0, '#334155');
    shirtGrad.addColorStop(0.5, '#1e293b');
    shirtGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = shirtGrad;
    ctx.fill();

    // Subtle collarbone V shadow
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.16, shY - u * 0.04);
    ctx.quadraticCurveTo(cx, shY + u * 0.12, cx + u * 0.16, shY - u * 0.04);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = u * 0.012;
    ctx.stroke();

    // Tailored dark obsidian blazer shoulders
    const coatGrad = ctx.createLinearGradient(cx - u * 0.65, shY, cx + u * 0.65, shY + u * 0.4);
    coatGrad.addColorStop(0, '#101521');
    coatGrad.addColorStop(0.35, '#1d2536');
    coatGrad.addColorStop(0.7, '#161d2c');
    coatGrad.addColorStop(1, '#0b0f19');

    ctx.beginPath();
    ctx.moveTo(cx - u * 0.22, shY - u * 0.07);
    ctx.bezierCurveTo(
      cx - u * 0.52,
      shY - u * 0.02,
      cx - u * 0.78,
      shY + u * 0.1,
      cx - u * 0.88,
      shY + u * 0.55,
    );
    ctx.lineTo(cx - u * 0.12, shY + u * 0.55);
    ctx.lineTo(cx - u * 0.1, shY + u * 0.24);
    ctx.closePath();
    ctx.fillStyle = coatGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + u * 0.22, shY - u * 0.07);
    ctx.bezierCurveTo(
      cx + u * 0.52,
      shY - u * 0.02,
      cx + u * 0.78,
      shY + u * 0.1,
      cx + u * 0.88,
      shY + u * 0.55,
    );
    ctx.lineTo(cx + u * 0.12, shY + u * 0.55);
    ctx.lineTo(cx + u * 0.1, shY + u * 0.24);
    ctx.closePath();
    ctx.fillStyle = coatGrad;
    ctx.fill();

    // Soft shoulder rim lights (amber left key + subtle slate right fill)
    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.32 + this.pose.auraLevel * 0.26})`;
    ctx.lineWidth = u * 0.015;
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.78, shY + u * 0.18);
    ctx.quadraticCurveTo(cx - u * 0.5, shY - u * 0.01, cx - u * 0.23, shY - u * 0.07);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
    ctx.lineWidth = u * 0.013;
    ctx.beginPath();
    ctx.moveTo(cx + u * 0.78, shY + u * 0.18);
    ctx.quadraticCurveTo(cx + u * 0.5, shY - u * 0.01, cx + u * 0.23, shY - u * 0.07);
    ctx.stroke();

    // Crisp blazer lapels
    ctx.fillStyle = '#242e42';
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.22, shY - u * 0.07);
    ctx.lineTo(cx - u * 0.08, shY + u * 0.28);
    ctx.lineTo(cx - u * 0.24, shY + u * 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + u * 0.22, shY - u * 0.07);
    ctx.lineTo(cx + u * 0.08, shY + u * 0.28);
    ctx.lineTo(cx + u * 0.24, shY + u * 0.2);
    ctx.closePath();
    ctx.fill();

    // Glowing AI assistant lapel pin (lightweight radial glow instead of shadowBlur)
    const pinGlow = ctx.createRadialGradient(
      cx + u * 0.22,
      shY + u * 0.13,
      u * 0.008,
      cx + u * 0.22,
      shY + u * 0.13,
      u * 0.065,
    );
    pinGlow.addColorStop(0, `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.65)`);
    pinGlow.addColorStop(1, `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0)`);
    ctx.fillStyle = pinGlow;
    ctx.beginPath();
    ctx.arc(cx + u * 0.22, shY + u * 0.13, u * 0.065, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + u * 0.22, shY + u * 0.13, u * 0.022, 0, Math.PI * 2);
    ctx.fillStyle = accent.hex;
    ctx.fill();
  }

  private drawNeck(ctx: CanvasRenderingContext2D, cx: number, shY: number, u: number) {
    const neckGrad = ctx.createLinearGradient(cx - u * 0.16, 0, cx + u * 0.16, 0);
    neckGrad.addColorStop(0, '#9f6948');
    neckGrad.addColorStop(0.45, '#d49d73');
    neckGrad.addColorStop(1, '#98613f');

    ctx.beginPath();
    ctx.moveTo(cx - u * 0.155, shY - u * 0.3);
    ctx.lineTo(cx + u * 0.155, shY - u * 0.3);
    ctx.quadraticCurveTo(cx + u * 0.175, shY - u * 0.05, cx + u * 0.22, shY - u * 0.02);
    ctx.quadraticCurveTo(cx, shY + u * 0.14, cx - u * 0.22, shY - u * 0.02);
    ctx.quadraticCurveTo(cx - u * 0.175, shY - u * 0.05, cx - u * 0.155, shY - u * 0.3);
    ctx.closePath();
    ctx.fillStyle = neckGrad;
    ctx.fill();

    // Chin drop shadow onto neck
    const shadowGrad = ctx.createLinearGradient(cx, shY - u * 0.26, cx, shY - u * 0.05);
    shadowGrad.addColorStop(0, 'rgba(42, 20, 12, 0.56)');
    shadowGrad.addColorStop(1, 'rgba(42, 20, 12, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, shY - u * 0.18, u * 0.17, u * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawHead(
    ctx: CanvasRenderingContext2D,
    u: number,
    accent: { r: number; g: number; b: number; hex: string },
  ) {
    // 1. Back hair silhouette
    ctx.fillStyle = '#15151c';
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.18, u * 0.44, u * 0.47, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Ears
    this.drawEar(ctx, -u * 0.38, -u * 0.01, u, false);
    this.drawEar(ctx, u * 0.38, -u * 0.01, u, true);

    // 3. Sleek glowing AI smart earpiece on right ear
    ctx.save();
    ctx.translate(u * 0.405, u * 0.01);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = u * 0.032;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, u * 0.068, -Math.PI * 0.55, Math.PI * 0.58);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(u * 0.025, u * 0.01, u * 0.03, u * 0.045, 0.15, 0, Math.PI * 2);
    ctx.fill();

    const earGlowR = u * (0.045 + this.pose.earGlow * 0.035);
    const earGrad = ctx.createRadialGradient(
      u * 0.032,
      u * 0.01,
      u * 0.005,
      u * 0.032,
      u * 0.01,
      earGlowR,
    );
    earGrad.addColorStop(0, `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.5 + this.pose.earGlow * 0.4})`);
    earGrad.addColorStop(1, `rgba(${accent.r}, ${accent.g}, ${accent.b}, 0)`);
    ctx.fillStyle = earGrad;
    ctx.beginPath();
    ctx.arc(u * 0.032, u * 0.01, earGlowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent.hex;
    ctx.beginPath();
    ctx.arc(u * 0.032, u * 0.01, u * 0.014, 0, Math.PI * 2);
    ctx.fill();

    // Subtle mic boom curving toward cheek
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.65)';
    ctx.lineWidth = u * 0.01;
    ctx.beginPath();
    ctx.moveTo(u * 0.02, u * 0.048);
    ctx.quadraticCurveTo(-u * 0.02, u * 0.17, -u * 0.15, u * 0.21);
    ctx.stroke();
    ctx.restore();

    // 4. Sculpted friendly face contour
    const jawDrop = this.pose.mouthOpen * u * 0.032;
    const facePath = () => {
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.49);
      ctx.bezierCurveTo(u * 0.34, -u * 0.49, u * 0.40, -u * 0.24, u * 0.38, -u * 0.01);
      ctx.bezierCurveTo(
        u * 0.365,
        u * 0.22 + jawDrop * 0.3,
        u * 0.23,
        u * 0.41 + jawDrop * 0.75,
        0,
        u * 0.445 + jawDrop,
      );
      ctx.bezierCurveTo(
        -u * 0.23,
        u * 0.41 + jawDrop * 0.75,
        -u * 0.365,
        u * 0.22 + jawDrop * 0.3,
        -u * 0.38,
        -u * 0.01,
      );
      ctx.bezierCurveTo(-u * 0.40, -u * 0.24, -u * 0.34, -u * 0.49, 0, -u * 0.49);
      ctx.closePath();
    };

    facePath();
    const skinGrad = ctx.createRadialGradient(
      -u * 0.12,
      -u * 0.16,
      u * 0.05,
      u * 0.02,
      u * 0.04,
      u * 0.56,
    );
    skinGrad.addColorStop(0, '#f0c4a0');
    skinGrad.addColorStop(0.45, '#dfa880');
    skinGrad.addColorStop(0.82, '#be8259');
    skinGrad.addColorStop(1, '#98603c');
    ctx.fillStyle = skinGrad;
    ctx.fill();

    // Subtle right rim light along cheek/jaw
    ctx.save();
    facePath();
    ctx.clip();
    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.32 + this.pose.auraLevel * 0.25})`;
    ctx.lineWidth = u * 0.028;
    ctx.beginPath();
    ctx.moveTo(u * 0.38, -u * 0.15);
    ctx.bezierCurveTo(u * 0.37, u * 0.18, u * 0.24, u * 0.4, u * 0.05, u * 0.45 + jawDrop);
    ctx.stroke();

    // Soft sculpted cheekbone blush / warmth
    const cheekAlpha = 0.14 + this.pose.smile * 0.08;
    for (const side of [-1, 1]) {
      const cg = ctx.createRadialGradient(
        side * u * 0.2,
        u * 0.09,
        u * 0.01,
        side * u * 0.2,
        u * 0.09,
        u * 0.13,
      );
      cg.addColorStop(0, `rgba(214, 108, 92, ${cheekAlpha})`);
      cg.addColorStop(1, 'rgba(214, 108, 92, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(side * u * 0.2, u * 0.09, u * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle groomed beard/jaw shadow for mature friendly assistant look
    const beardGrad = ctx.createLinearGradient(0, u * 0.17, 0, u * 0.46 + jawDrop);
    beardGrad.addColorStop(0, 'rgba(28, 22, 20, 0)');
    beardGrad.addColorStop(0.55, 'rgba(28, 22, 20, 0.16)');
    beardGrad.addColorStop(1, 'rgba(24, 18, 16, 0.34)');
    ctx.fillStyle = beardGrad;
    ctx.beginPath();
    ctx.ellipse(0, u * 0.34 + jawDrop * 0.65, u * 0.36, u * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Forehead soft highlight
    const fhGrad = ctx.createRadialGradient(-u * 0.06, -u * 0.25, u * 0.02, -u * 0.04, -u * 0.22, u * 0.2);
    fhGrad.addColorStop(0, 'rgba(255, 240, 222, 0.25)');
    fhGrad.addColorStop(1, 'rgba(255, 240, 222, 0)');
    ctx.fillStyle = fhGrad;
    ctx.fillRect(-u * 0.3, -u * 0.45, u * 0.6, u * 0.38);

    ctx.restore();

    // 5. Eyes & Eyebrows
    const eyeY = -u * 0.055;
    const eyeX = u * 0.155;
    this.drawEye(ctx, -eyeX, eyeY, u, -1);
    this.drawEye(ctx, eyeX, eyeY, u, 1);
    this.drawEyebrow(ctx, -eyeX, eyeY - u * 0.095, u, -1);
    this.drawEyebrow(ctx, eyeX, eyeY - u * 0.095, u, 1);

    // 6. Refined Nose
    this.drawNose(ctx, u);

    // 7. Real-time Lip-Sync Mouth
    this.drawMouth(ctx, u, jawDrop);

    // 8. Styled Layered Dark Hair
    this.drawHair(ctx, u, accent);
  }

  private drawEar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    u: number,
    isRight: boolean,
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(isRight ? 1 : -1, 1);
    ctx.fillStyle = '#bd8159';
    ctx.beginPath();
    ctx.ellipse(0, 0, u * 0.055, u * 0.098, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#97603e';
    ctx.beginPath();
    ctx.ellipse(u * 0.008, u * 0.004, u * 0.028, u * 0.056, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawEye(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    u: number,
    side: -1 | 1,
  ) {
    const ew = u * 0.094;
    const eh = u * 0.052;
    const openScale = Math.max(0.06, 1 - this.pose.blink * 0.94);

    ctx.save();
    ctx.translate(x, y);

    // Soft orbital socket shadow
    const sock = ctx.createRadialGradient(0, 0, ew * 0.3, 0, 0, ew * 1.45);
    sock.addColorStop(0, 'rgba(92, 48, 30, 0.24)');
    sock.addColorStop(1, 'rgba(92, 48, 30, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.01, ew * 1.35, eh * 1.65, 0, 0, Math.PI * 2);
    ctx.fill();

    // Almond clip shape
    const clipEye = () => {
      ctx.beginPath();
      ctx.moveTo(-ew, 0);
      ctx.quadraticCurveTo(0, -eh * 1.45 * openScale, ew, 0);
      ctx.quadraticCurveTo(0, eh * 1.2 * openScale, -ew, 0);
      ctx.closePath();
    };

    ctx.save();
    clipEye();
    ctx.clip();

    // Sclera with top shadow
    const scleraGrad = ctx.createLinearGradient(0, -eh, 0, eh);
    scleraGrad.addColorStop(0, '#cfd6df');
    scleraGrad.addColorStop(0.4, '#f5f6f8');
    scleraGrad.addColorStop(1, '#e6e8ec');
    ctx.fillStyle = scleraGrad;
    ctx.fillRect(-ew, -eh * 1.5, ew * 2, eh * 3);

    // Iris + Pupil with smooth gaze offset
    const gx = this.pose.eyeGazeX * u * 0.022;
    const gy = this.pose.eyeGazeY * u * 0.012;
    const irisR = u * 0.044;

    const irisGrad = ctx.createRadialGradient(gx, gy - irisR * 0.1, irisR * 0.15, gx, gy, irisR);
    irisGrad.addColorStop(0, '#5a3821');
    irisGrad.addColorStop(0.6, '#362115');
    irisGrad.addColorStop(1, '#1a110c');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(gx, gy, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle warm iris highlight arc
    ctx.strokeStyle = 'rgba(217, 155, 92, 0.35)';
    ctx.lineWidth = u * 0.008;
    ctx.beginPath();
    ctx.arc(gx, gy, irisR * 0.68, 0.35, Math.PI - 0.35);
    ctx.stroke();

    // Pupil
    ctx.fillStyle = '#09090d';
    ctx.beginPath();
    ctx.arc(gx, gy, irisR * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Crisp specular catchlights (brings avatar to life!)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.arc(gx - irisR * 0.3, gy - irisR * 0.32, irisR * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.arc(gx + irisR * 0.28, gy + irisR * 0.24, irisR * 0.095, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Crisp upper eyelid lash line
    ctx.strokeStyle = '#181414';
    ctx.lineWidth = u * 0.017;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-ew * 1.02, 0);
    ctx.quadraticCurveTo(0, -eh * 1.46 * openScale, ew * 1.02, 0);
    ctx.stroke();

    // Delicate upper lid crease
    ctx.strokeStyle = 'rgba(92, 52, 34, 0.4)';
    ctx.lineWidth = u * 0.007;
    ctx.beginPath();
    ctx.moveTo(-ew * 0.85, -eh * 0.65 * openScale);
    ctx.quadraticCurveTo(
      side * u * 0.005,
      -eh * 1.85 * openScale - u * 0.01,
      ew * 0.85,
      -eh * 0.62 * openScale,
    );
    ctx.stroke();

    ctx.restore();
  }

  private drawEyebrow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    u: number,
    side: -1 | 1,
  ) {
    const lift = this.pose.browLift * u * 0.032;
    ctx.save();
    ctx.translate(x, y - lift);
    ctx.scale(side, 1);

    ctx.fillStyle = '#1c1718';
    ctx.beginPath();
    ctx.moveTo(-u * 0.115, u * 0.012);
    ctx.quadraticCurveTo(0, -u * 0.036, u * 0.115, u * 0.02);
    ctx.quadraticCurveTo(0, -u * 0.004, -u * 0.112, u * 0.03);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawNose(ctx: CanvasRenderingContext2D, u: number) {
    // Soft bridge highlight
    const bridge = ctx.createLinearGradient(-u * 0.03, -u * 0.06, u * 0.03, u * 0.11);
    bridge.addColorStop(0, 'rgba(255, 232, 208, 0.05)');
    bridge.addColorStop(0.55, 'rgba(255, 232, 208, 0.25)');
    bridge.addColorStop(1, 'rgba(255, 232, 208, 0.08)');
    ctx.fillStyle = bridge;
    ctx.beginPath();
    ctx.moveTo(-u * 0.018, -u * 0.05);
    ctx.lineTo(u * 0.01, -u * 0.05);
    ctx.lineTo(u * 0.022, u * 0.11);
    ctx.lineTo(-u * 0.028, u * 0.11);
    ctx.closePath();
    ctx.fill();

    // Soft side shadow
    ctx.strokeStyle = 'rgba(110, 62, 38, 0.24)';
    ctx.lineWidth = u * 0.016;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(u * 0.032, -u * 0.02);
    ctx.quadraticCurveTo(u * 0.055, u * 0.08, u * 0.062, u * 0.115);
    ctx.stroke();

    // Underside nose shadow
    ctx.fillStyle = 'rgba(92, 46, 28, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, u * 0.132, u * 0.072, u * 0.024, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft nostrils
    ctx.fillStyle = 'rgba(62, 28, 18, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-u * 0.038, u * 0.128, u * 0.018, u * 0.009, 0.25, 0, Math.PI * 2);
    ctx.ellipse(u * 0.038, u * 0.128, u * 0.018, u * 0.009, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawMouth(ctx: CanvasRenderingContext2D, u: number, jawDrop: number) {
    const my = u * 0.25 + jawDrop * 0.35;
    const open = this.pose.mouthOpen;
    const round = this.pose.mouthRound;
    const smileLift = this.pose.smile * u * 0.032;
    const halfW = u * 0.132 * this.pose.mouthWidth * (1 - round * 0.18);
    const openH = open * u * 0.105 * (0.85 + round * 0.35);

    ctx.save();
    ctx.translate(0, my);

    if (openH < u * 0.012) {
      // Friendly resting smile
      ctx.fillStyle = 'rgba(182, 108, 86, 0.38)';
      ctx.beginPath();
      ctx.moveTo(-halfW, -smileLift * 0.45);
      ctx.quadraticCurveTo(0, -u * 0.026, halfW, -smileLift * 0.45);
      ctx.quadraticCurveTo(0, u * 0.014, -halfW, -smileLift * 0.45);
      ctx.fill();

      ctx.strokeStyle = '#75392e';
      ctx.lineWidth = u * 0.016;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-halfW, -smileLift * 0.42);
      ctx.quadraticCurveTo(0, u * 0.024 + smileLift * 0.15, halfW, -smileLift * 0.42);
      ctx.stroke();

      // Lower lip soft cushion highlight
      ctx.fillStyle = 'rgba(232, 166, 138, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, u * 0.036, halfW * 0.45, u * 0.015, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return;
    }

    // Articulated speaking mouth cavity
    const lipPath = () => {
      ctx.beginPath();
      ctx.moveTo(-halfW, -smileLift * 0.35);
      ctx.quadraticCurveTo(-halfW * 0.35, -u * 0.025 - openH * 0.25, 0, -u * 0.014 - openH * 0.22);
      ctx.quadraticCurveTo(halfW * 0.35, -u * 0.025 - openH * 0.25, halfW, -smileLift * 0.35);
      ctx.quadraticCurveTo(halfW * 0.55, openH * 1.15, 0, openH * 1.18);
      ctx.quadraticCurveTo(-halfW * 0.55, openH * 1.15, -halfW, -smileLift * 0.35);
      ctx.closePath();
    };

    ctx.save();
    lipPath();
    ctx.clip();

    // Inner mouth dark gradient
    const innerGrad = ctx.createLinearGradient(0, -openH * 0.3, 0, openH * 1.2);
    innerGrad.addColorStop(0, '#2a0c10');
    innerGrad.addColorStop(0.5, '#4b161b');
    innerGrad.addColorStop(1, '#310d11');
    ctx.fillStyle = innerGrad;
    ctx.fillRect(-halfW * 1.2, -openH * 0.6, halfW * 2.4, openH * 2.2);

    // Upper teeth arc
    ctx.fillStyle = '#f2ede6';
    ctx.beginPath();
    ctx.moveTo(-halfW * 0.72, -u * 0.02 - openH * 0.2);
    ctx.quadraticCurveTo(0, openH * 0.22, halfW * 0.72, -u * 0.02 - openH * 0.2);
    ctx.lineTo(halfW * 0.72, -u * 0.06 - openH * 0.4);
    ctx.lineTo(-halfW * 0.72, -u * 0.06 - openH * 0.4);
    ctx.closePath();
    ctx.fill();

    // Soft curved tongue inside bottom cavity
    const tongueGrad = ctx.createRadialGradient(0, openH * 0.78, openH * 0.06, 0, openH * 0.85, halfW * 0.65);
    tongueGrad.addColorStop(0, '#d06a70');
    tongueGrad.addColorStop(1, '#8c353d');
    ctx.fillStyle = tongueGrad;
    ctx.beginPath();
    ctx.ellipse(0, openH * 0.92, halfW * 0.62, Math.max(u * 0.02, openH * 0.56), 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Sculpted upper & lower lip border
    lipPath();
    ctx.strokeStyle = '#9c5643';
    ctx.lineWidth = u * 0.017;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Lower lip highlight sheen
    ctx.fillStyle = 'rgba(235, 174, 146, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, openH * 1.15 + u * 0.018, halfW * 0.4, u * 0.013, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawHair(
    ctx: CanvasRenderingContext2D,
    u: number,
    accent: { r: number; g: number; b: number; hex: string },
  ) {
    const hairGrad = ctx.createLinearGradient(-u * 0.36, -u * 0.68, u * 0.38, -u * 0.08);
    hairGrad.addColorStop(0, '#332926');
    hairGrad.addColorStop(0.38, '#1d1a21');
    hairGrad.addColorStop(1, '#0e0e14');

    // Back crown mass with modern textured silhouette (no round helmet look!)
    ctx.fillStyle = hairGrad;
    ctx.beginPath();
    ctx.moveTo(-u * 0.385, -u * 0.02);
    // Left taper sideburn up toward temple
    ctx.bezierCurveTo(-u * 0.45, -u * 0.22, -u * 0.46, -u * 0.42, -u * 0.35, -u * 0.54);
    // Sculpted quiff / volumetric swept top locks
    ctx.bezierCurveTo(-u * 0.28, -u * 0.66, -u * 0.12, -u * 0.72, u * 0.02, -u * 0.68);
    ctx.bezierCurveTo(u * 0.12, -u * 0.74, u * 0.32, -u * 0.68, u * 0.38, -u * 0.55);
    ctx.bezierCurveTo(u * 0.48, -u * 0.43, u * 0.46, -u * 0.22, u * 0.395, -u * 0.02);
    // Right temple & trimmed sideburn
    ctx.lineTo(u * 0.36, -u * 0.08);
    ctx.bezierCurveTo(u * 0.35, -u * 0.24, u * 0.29, -u * 0.35, u * 0.15, -u * 0.385);
    // Layered textured front fringe sweeping left-to-right
    ctx.bezierCurveTo(u * 0.06, -u * 0.4, -u * 0.02, -u * 0.32, -u * 0.11, -u * 0.36);
    ctx.bezierCurveTo(-u * 0.2, -u * 0.39, -u * 0.27, -u * 0.29, -u * 0.33, -u * 0.25);
    ctx.bezierCurveTo(-u * 0.36, -u * 0.18, -u * 0.36, -u * 0.1, -u * 0.365, -u * 0.02);
    ctx.closePath();
    ctx.fill();

    // Sweeping dimensional strand tuft on upper-left crown
    ctx.fillStyle = '#252026';
    ctx.beginPath();
    ctx.moveTo(-u * 0.29, -u * 0.41);
    ctx.quadraticCurveTo(-u * 0.04, -u * 0.67, u * 0.28, -u * 0.52);
    ctx.quadraticCurveTo(u * 0.02, -u * 0.54, -u * 0.29, -u * 0.41);
    ctx.closePath();
    ctx.fill();

    // Natural specular sheen bands catching studio key light
    ctx.strokeStyle = 'rgba(255, 224, 186, 0.26)';
    ctx.lineWidth = u * 0.022;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-u * 0.26, -u * 0.45);
    ctx.quadraticCurveTo(-u * 0.04, -u * 0.62, u * 0.18, -u * 0.54);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 232, 204, 0.15)';
    ctx.lineWidth = u * 0.014;
    ctx.beginPath();
    ctx.moveTo(-u * 0.14, -u * 0.58);
    ctx.quadraticCurveTo(u * 0.06, -u * 0.66, u * 0.27, -u * 0.56);
    ctx.stroke();

    // Subtle colored rim light along right crown edge
    ctx.strokeStyle = `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.32 + this.pose.auraLevel * 0.28})`;
    ctx.lineWidth = u * 0.015;
    ctx.beginPath();
    ctx.moveTo(u * 0.18, -u * 0.66);
    ctx.quadraticCurveTo(u * 0.41, -u * 0.55, u * 0.435, -u * 0.26);
    ctx.stroke();
  }

  protected render() {
    return html`<canvas
      data-testid="jarvis-avatar-canvas"
      data-avatar-state=${this.avatarState}
      role="img"
      aria-label="${this.assistantName} virtual AI assistant avatar (${this.avatarState})"></canvas>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'gdm-live-audio-visuals-3d': GdmLiveAudioVisuals3D;
  }
}
