/* tslint:disable */
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Session,
} from './genaiProxy';
import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { createBlob, decode, decodeAudioData } from './utils';
import { brainStore, type BrainState } from './src/lib/brainStore';
import { executeBrainToolCall, LIVE_BRAIN_TOOLS } from './src/lib/brainTools';
import './visual-3d';
import './src/components/brain-drawer';
import type { ChatMessage, DrawerTab } from './src/components/brain-drawer';

@customElement('gdm-live-audio')
export class GdmLiveAudio extends LitElement {
  @state() private isRecording = false;
  @state() private isConnecting = false;
  @state() private status = '';
  @state() private error = '';
  @state() private brainState: BrainState = brainStore.getSnapshot();
  @state() private drawerOpen = false;
  @state() private drawerTab: DrawerTab = 'memories';
  @state() private dockCollapsed = false;
  @state() private chatMessages: ChatMessage[] = [];
  @state() private liveTranscript = '';
  @state() private authBusy = false;

  private client: GoogleGenAI | null = null;
  private session: Session | null = null;
  private sessionConnected = false;
  private lastSyncedRevision = '';
  private unsubBrain: (() => void) | null = null;

  private inputAudioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  @state() private inputNode!: AudioNode;
  @state() private outputNode!: AudioNode;
  private nextStartTime = 0;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private scriptProcessorNode: ScriptProcessorNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();

  static styles = css`
    :host {
      display: block;
      position: relative;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
      background: #0b0d12;
      color: #f8fafc;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    }

    .topbar {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 32px;
      padding: 14px 24px;
      background: rgba(11, 13, 18, 0.88);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    .brand {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: #f8fafc;
      white-space: nowrap;
      flex-shrink: 0;
      text-decoration: none;
    }

    .nav-links {
      display: flex;
      align-items: center;
      gap: 20px;
    }

    .nav-link {
      background: transparent;
      border: none;
      padding: 6px 4px;
      color: #cbd5e1;
      font-family: inherit;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      border-bottom: 2px solid transparent;
      transition: color 150ms ease, border-color 150ms ease;
    }

    .nav-link:hover {
      color: #f8fafc;
    }

    .nav-link.active {
      color: #fbbf24;
      border-bottom-color: #f59e0b;
    }

    .auth-zone {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .auth-user {
      font-size: 13px;
      color: #94a3b8;
      max-width: 180px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .auth-btn {
      min-height: 40px;
      padding: 8px 16px;
      border-radius: 8px;
      border: 1px solid rgba(245, 158, 11, 0.4);
      background: rgba(245, 158, 11, 0.12);
      color: #fde68a;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 150ms ease;
    }

    .auth-btn:hover:not(:disabled) {
      background: rgba(245, 158, 11, 0.22);
    }

    .auth-btn:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .hero-caption {
      position: fixed;
      top: 84px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 15;
      width: min(900px, 94vw);
      text-align: center;
      pointer-events: none;
    }

    .greeting-line {
      margin: 0;
      font-size: 15px;
      font-weight: 500;
      line-height: 1.5;
      color: #e2e8f0;
      text-shadow: 0 2px 12px rgba(0, 0, 0, 0.8);
    }

    .sub-meta {
      margin: 6px 0 0;
      font-size: 12px;
      color: #94a3b8;
      font-variant-numeric: tabular-nums;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 4px 10px;
    }

    .sub-meta > span {
      white-space: nowrap;
    }

    .mono {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }

    .transcript-box {
      position: fixed;
      bottom: 112px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 16;
      width: min(640px, 92vw);
      padding: 10px 16px;
      border-radius: 10px;
      background: rgba(16, 20, 29, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.1);
      color: #f1f5f9;
      font-size: 14px;
      line-height: 1.5;
      text-align: center;
    }

    .error-banner {
      position: fixed;
      bottom: 112px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 17;
      width: min(640px, 92vw);
      padding: 10px 16px;
      border-radius: 10px;
      background: rgba(127, 29, 29, 0.92);
      border: 1px solid rgba(248, 113, 113, 0.4);
      color: #fecaca;
      font-size: 13px;
      text-align: center;
    }

    .dock-wrapper {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 20;
      width: max-content;
      max-width: min(940px, 94vw);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }

    .dock-toggle {
      min-height: 32px;
      padding: 4px 12px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(16, 20, 29, 0.92);
      color: #cbd5e1;
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
    }

    .dock-toggle:hover {
      background: rgba(28, 35, 50, 0.96);
    }

    .dock {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 10px 14px;
      border-radius: 12px;
      background: rgba(16, 20, 29, 0.94);
      border: 1px solid rgba(255, 255, 255, 0.1);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1),
        opacity 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .dock.collapsed {
      display: none;
    }

    .dock-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 42px;
      padding: 8px 16px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.05);
      color: #f8fafc;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 150ms ease, border-color 150ms ease;
    }

    .dock-btn:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.12);
    }

    .dock-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .dock-btn.primary {
      background: #d97706;
      border-color: #f59e0b;
      color: #0b0d12;
    }

    .dock-btn.primary:hover:not(:disabled) {
      background: #f59e0b;
    }

    .dock-btn.recording {
      background: #dc2626;
      border-color: #ef4444;
      color: #ffffff;
    }

    .dock-btn.recording:hover:not(:disabled) {
      background: #ef4444;
    }

    button:focus-visible {
      outline: 2px solid #f59e0b;
      outline-offset: 2px;
    }

    @media (max-width: 768px) {
      .topbar {
        padding: 12px 14px;
        gap: 12px;
      }

      .nav-links {
        display: none;
      }

      .auth-user {
        display: none;
      }

      .dock {
        flex-wrap: wrap;
        padding: 8px 10px;
        gap: 8px;
      }

      .dock-btn {
        min-height: 44px;
        padding: 8px 12px;
        font-size: 12px;
      }

      .hero-caption {
        top: 72px;
      }
    }
  `;

  constructor() {
    super();
    this.initAudioNodes();
  }

  connectedCallback() {
    super.connectedCallback();
    this.unsubBrain = brainStore.subscribe((nextState) => {
      const prevRev = this.brainState?.revision;
      this.brainState = nextState;
      if (
        prevRev &&
        prevRev !== nextState.revision &&
        this.session &&
        this.sessionConnected
      ) {
        this.syncBrainToLiveSession(nextState);
      }
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsubBrain?.();
    this.unsubBrain = null;
    this.stopRecording();
    try {
      this.session?.close();
    } catch {}
  }

  private initAudioNodes() {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    this.inputAudioContext = new AudioCtx({ sampleRate: 16000 });
    this.outputAudioContext = new AudioCtx({ sampleRate: 24000 });
    this.inputNode = this.inputAudioContext.createGain();
    this.outputNode = this.outputAudioContext.createGain();
    this.outputNode.connect(this.outputAudioContext.destination);
    this.nextStartTime = this.outputAudioContext.currentTime;
  }

  private syncBrainToLiveSession(state: BrainState) {
    if (!this.session || !this.sessionConnected) return;
    if (this.lastSyncedRevision === state.revision) return;
    this.lastSyncedRevision = state.revision;
    try {
      this.session.sendContextUpdate?.({
        systemInstruction: state.systemPrompt,
      });
      this.status = 'Brain updated from database.';
    } catch (err) {
      console.warn('Failed to push live context update:', err);
    }
  }

  private async ensureLiveSession(): Promise<boolean> {
    if (this.session && this.sessionConnected) return true;
    if (this.isConnecting) return false;

    this.isConnecting = true;
    this.error = '';
    this.status = 'Connecting to Jarvis voice...';

    try {
      if (!this.client) {
        this.client = new GoogleGenAI({
          apiKey: 'server-side',
          apiVersion: 'v1beta',
        });
      }

      const currentBrain = brainStore.getSnapshot();
      this.lastSyncedRevision = currentBrain.revision;

      this.session = await this.client.live.connect({
        model: 'gemini-4-live',
        callbacks: {
          onopen: () => {
            this.sessionConnected = true;
            this.status = 'Jarvis voice ready.';
          },
          onmessage: async (message: LiveServerMessage) => {
            await this.handleLiveMessage(message);
          },
          onerror: (e: ErrorEvent) => {
            this.error = e?.message || 'Voice connection error.';
          },
          onclose: (e: CloseEvent) => {
            this.sessionConnected = false;
            this.status = e?.reason ? `Closed: ${e.reason}` : 'Voice closed.';
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Orus' } },
          },
          systemInstruction: currentBrain.systemPrompt,
          outputAudioTranscription: {},
          inputAudioTranscription: {},
          tools: [{ functionDeclarations: LIVE_BRAIN_TOOLS }],
        },
      });

      this.sessionConnected = true;
      this.isConnecting = false;
      return true;
    } catch (err) {
      this.isConnecting = false;
      this.sessionConnected = false;
      this.error =
        err instanceof Error ? err.message : 'Could not connect to Jarvis voice.';
      return false;
    }
  }

  private async handleLiveMessage(message: LiveServerMessage) {
    const parts = message.serverContent?.modelTurn?.parts ?? [];
    for (const part of parts) {
      const audio = part?.inlineData;
      if (audio?.data && this.outputAudioContext) {
        this.nextStartTime = Math.max(
          this.nextStartTime,
          this.outputAudioContext.currentTime,
        );
        const audioBuffer = await decodeAudioData(
          decode(audio.data),
          this.outputAudioContext,
          24000,
          1,
        );
        const source = this.outputAudioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.outputNode);
        source.addEventListener('ended', () => {
          this.sources.delete(source);
        });
        source.start(this.nextStartTime);
        this.nextStartTime += audioBuffer.duration;
        this.sources.add(source);
      }
    }

    const inputText = message.serverContent?.inputTranscription?.text;
    if (inputText) {
      this.liveTranscript = `You: ${inputText}`;
      this.appendChat({ role: 'user', text: inputText });
    }

    const outputText = message.serverContent?.outputTranscription?.text;
    if (outputText) {
      this.liveTranscript = `${this.brainState.profile.assistantName}: ${outputText}`;
      this.appendChat({ role: 'assistant', text: outputText });
    }

    const toolCalls = message.toolCall?.functionCalls ?? [];
    if (toolCalls.length > 0 && this.session) {
      const functionResponses = [];
      for (const call of toolCalls) {
        const outcome = await executeBrainToolCall(
          call.name,
          call.args || call.arguments || {},
        );
        this.appendChat({ role: 'system', text: outcome.summary });
        functionResponses.push({
          id: call.id,
          name: call.name,
          response: outcome,
        });
      }
      this.session.sendToolResponse({ functionResponses });
    }

    if (message.serverContent?.interrupted) {
      for (const source of this.sources.values()) {
        try {
          source.stop();
        } catch {}
        this.sources.delete(source);
      }
      this.nextStartTime = 0;
    }
  }

  private async startRecording() {
    if (this.isRecording) return;

    this.error = '';
    await this.inputAudioContext?.resume();
    await this.outputAudioContext?.resume();

    const connected = await this.ensureLiveSession();
    if (!connected || !this.inputAudioContext) return;

    this.status = 'Requesting microphone access...';

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });

      this.sourceNode = this.inputAudioContext.createMediaStreamSource(
        this.mediaStream,
      );
      this.sourceNode.connect(this.inputNode);

      const bufferSize = 2048;
      this.scriptProcessorNode = this.inputAudioContext.createScriptProcessor(
        bufferSize,
        1,
        1,
      );

      this.scriptProcessorNode.onaudioprocess = (audioProcessingEvent) => {
        if (!this.isRecording || !this.session || !this.sessionConnected) return;
        const pcmData = audioProcessingEvent.inputBuffer.getChannelData(0);
        this.session.sendRealtimeInput({ audio: createBlob(pcmData) });
      };

      this.sourceNode.connect(this.scriptProcessorNode);
      this.scriptProcessorNode.connect(this.inputAudioContext.destination);

      this.isRecording = true;
      this.status = 'Listening — speak in Urdu, Roman Urdu, or English.';
    } catch (err) {
      this.error =
        err instanceof Error
          ? `Microphone error: ${err.message}`
          : 'Microphone permission denied.';
      this.stopRecording();
    }
  }

  private stopRecording() {
    this.isRecording = false;

    if (this.scriptProcessorNode && this.sourceNode) {
      try {
        this.scriptProcessorNode.disconnect();
        this.sourceNode.disconnect();
      } catch {}
    }

    this.scriptProcessorNode = null;
    this.sourceNode = null;

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    if (this.status.startsWith('Listening')) {
      this.status = 'Microphone paused.';
    }
  }

  private async resetSession() {
    this.stopRecording();
    try {
      this.session?.close();
    } catch {}
    this.session = null;
    this.sessionConnected = false;
    this.liveTranscript = '';
    this.error = '';
    this.status = 'Session reset. Latest database brain loaded.';
  }

  private openDrawer(tab: DrawerTab) {
    this.drawerTab = tab;
    this.drawerOpen = true;
  }

  private appendChat(msg: Omit<ChatMessage, 'id' | 'timestamp'>) {
    const next: ChatMessage = {
      ...msg,
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    this.chatMessages = [...this.chatMessages.slice(-40), next];
  }

  private async handleAuthClick() {
    if (this.authBusy) return;
    this.authBusy = true;
    this.error = '';
    try {
      if (this.brainState.user) {
        await brainStore.signOut();
      } else {
        await brainStore.signIn();
      }
    } catch (err) {
      this.error =
        err instanceof Error ? err.message : 'Google Sign-In failed.';
    } finally {
      this.authBusy = false;
    }
  }

  render() {
    const p = this.brainState.profile;
    const memoriesCount = this.brainState.memories.length;
    const user = this.brainState.user;

    return html`
      <header class="topbar">
        <a
          href="#top"
          class="brand"
          @click=${(e: Event) => {
            e.preventDefault();
            this.drawerOpen = false;
          }}>
          ${p.assistantName} · ${p.companyName}
        </a>

        <nav class="nav-links" aria-label="Primary navigation">
          <button
            type="button"
            class="nav-link ${!this.drawerOpen ? 'active' : ''}"
            @click=${() => {
              this.drawerOpen = false;
            }}>
            Orb
          </button>
          <button
            type="button"
            class="nav-link ${this.drawerOpen && this.drawerTab === 'memories' ? 'active' : ''}"
            @click=${() => this.openDrawer('memories')}>
            Memories (${memoriesCount})
          </button>
          <button
            type="button"
            class="nav-link ${this.drawerOpen && this.drawerTab === 'profile' ? 'active' : ''}"
            @click=${() => this.openDrawer('profile')}>
            Owner & Office
          </button>
          <button
            type="button"
            class="nav-link ${this.drawerOpen && this.drawerTab === 'chat' ? 'active' : ''}"
            @click=${() => this.openDrawer('chat')}>
            Ask Jarvis
          </button>
        </nav>

        <div class="auth-zone">
          ${user
            ? html`<span class="auth-user">${user.email || user.displayName}</span>`
            : ''}
          <button
            type="button"
            class="auth-btn"
            ?disabled=${this.authBusy}
            @click=${this.handleAuthClick}>
            ${user ? 'Sign Out' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <div class="hero-caption">
        <p class="greeting-line">${p.greetingMessage}</p>
        <p class="sub-meta">
          <span>${p.ownerName}</span>
          <span aria-hidden="true">·</span>
          <span class="mono">Min Fee ${p.minimumFeePkr} PKR</span>
          <span aria-hidden="true">·</span>
          <span class="mono">${p.contactPhone}</span>
          <span aria-hidden="true">·</span>
          <span>${p.officeHours}</span>
        </p>
      </div>

      <gdm-live-audio-visuals-3d
        .inputNode=${this.inputNode}
        .outputNode=${this.outputNode}></gdm-live-audio-visuals-3d>

      ${this.error
        ? html`<div class="error-banner" role="alert">${this.error}</div>`
        : this.liveTranscript || this.status
          ? html`<div class="transcript-box">${this.liveTranscript || this.status}</div>`
          : ''}

      <div class="dock-wrapper">
        <button
          type="button"
          class="dock-toggle"
          aria-expanded=${!this.dockCollapsed}
          @click=${() => {
            this.dockCollapsed = !this.dockCollapsed;
          }}>
          ${this.dockCollapsed ? 'Show Controls' : 'Hide Controls'}
        </button>

        <div class="dock ${this.dockCollapsed ? 'collapsed' : ''}" role="toolbar" aria-label="Jarvis controls">
          ${!this.isRecording
            ? html`
                <button
                  type="button"
                  id="startButton"
                  class="dock-btn primary"
                  ?disabled=${this.isConnecting}
                  @click=${this.startRecording}>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true">
                    <path
                      d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.91-3c-.49 0-.9.36-.98.85C16.52 14.2 14.47 16 12 16s-4.52-1.8-4.93-4.15c-.08-.49-.49-.85-.98-.85-.61 0-1.09.54-1 1.14.49 3 2.89 5.35 5.91 5.78V20c0 .55.45 1 1 1s1-.45 1-1v-2.08c3.02-.43 5.42-2.78 5.91-5.78.1-.6-.39-1.14-1-1.14z"
                    />
                  </svg>
                  ${this.isConnecting ? 'Connecting...' : 'Start Voice'}
                </button>
              `
            : html`
                <button
                  type="button"
                  id="stopButton"
                  class="dock-btn recording"
                  @click=${this.stopRecording}>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true">
                    <rect x="5" y="5" width="14" height="14" rx="2" />
                  </svg>
                  Stop Voice
                </button>
              `}

          <button
            type="button"
            id="resetButton"
            class="dock-btn"
            @click=${this.resetSession}>
            Reset
          </button>

          <button
            type="button"
            id="brainVaultButton"
            class="dock-btn"
            @click=${() => this.openDrawer('memories')}>
            Brain Vault (${memoriesCount})
          </button>

          <button
            type="button"
            id="askJarvisButton"
            class="dock-btn"
            @click=${() => this.openDrawer('chat')}>
            Ask Jarvis
          </button>
        </div>
      </div>

      <jarvis-brain-drawer
        .open=${this.drawerOpen}
        .activeTab=${this.drawerTab}
        .brainState=${this.brainState}
        .chatMessages=${this.chatMessages}
        @close-drawer=${() => {
          this.drawerOpen = false;
        }}
        @tab-change=${(e: CustomEvent<{ tab: DrawerTab }>) => {
          this.drawerTab = e.detail.tab;
        }}
        @append-chat=${(e: CustomEvent<ChatMessage>) => {
          this.chatMessages = [...this.chatMessages.slice(-40), e.detail];
        }}></jarvis-brain-drawer>
    `;
  }
}
