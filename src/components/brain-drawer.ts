import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  BRAIN_LIMITS,
  MEMORY_CATEGORIES,
  filterMemories,
  type BrainMemory,
  type BrainProfile,
  type MemoryCategory,
} from '../lib/brainLogic';
import { brainStore, type BrainState } from '../lib/brainStore';
import { executeBrainToolCall } from '../lib/brainTools';

export type DrawerTab = 'memories' | 'profile' | 'chat';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
}

const QUICK_PROMPTS = [
  'Tumhein kis ne banaya hai?',
  'Consultation fee kitni hai?',
  'FBR filer aur karobari qarza ke liye help chahiye',
  'Office timing aur contact details batao',
];

@customElement('jarvis-brain-drawer')
export class JarvisBrainDrawer extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ type: String }) activeTab: DrawerTab = 'memories';
  @property({ type: Object }) brainState!: BrainState;
  @property({ type: Array }) chatMessages: ChatMessage[] = [];

  @state() private searchQuery = '';
  @state() private categoryFilter: MemoryCategory | 'All' = 'All';
  @state() private showAddForm = false;
  @state() private editingId: string | null = null;
  @state() private formTitle = '';
  @state() private formCategory: MemoryCategory = 'Custom';
  @state() private formContent = '';
  @state() private formActive = true;
  @state() private formError = '';
  @state() private formSuccess = '';

  @state() private profileDraft: Partial<BrainProfile> = {};
  @state() private profileStatus = '';
  @state() private profileError = '';
  @state() private savingProfile = false;

  @state() private chatInput = '';
  @state() private chatSending = false;
  @state() private chatError = '';

  static styles = css`
    :host {
      display: block;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      color: #f8fafc;
    }

    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 40;
      background: rgba(5, 7, 11, 0.68);
      opacity: 0;
      pointer-events: none;
      transition: opacity 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .backdrop.open {
      opacity: 1;
      pointer-events: auto;
    }

    .panel {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 50;
      width: min(560px, 100vw);
      background: #10141d;
      border-left: 1px solid rgba(255, 255, 255, 0.1);
      display: flex;
      flex-direction: column;
      transform: translateX(100%);
      visibility: hidden;
      pointer-events: none;
      transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1), visibility 200ms;
      box-shadow: -16px 0 48px rgba(0, 0, 0, 0.55);
    }

    .panel.open {
      transform: translateX(0);
      visibility: visible;
      pointer-events: auto;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 18px 20px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    .header-title-group {
      min-width: 0;
    }

    .panel-title {
      margin: 0;
      font-size: 17px;
      font-weight: 600;
      color: #f8fafc;
      letter-spacing: -0.01em;
    }

    .panel-meta {
      margin: 4px 0 0;
      font-size: 12px;
      color: #94a3b8;
      font-variant-numeric: tabular-nums;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }

    .mono {
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
    }

    .close-btn {
      min-width: 40px;
      min-height: 40px;
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.04);
      color: #e2e8f0;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 150ms ease;
    }

    .close-btn:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .close-btn:focus-visible,
    button:focus-visible,
    input:focus-visible,
    textarea:focus-visible,
    select:focus-visible {
      outline: 2px solid #f59e0b;
      outline-offset: 2px;
    }

    .tabs {
      display: flex;
      gap: 6px;
      padding: 12px 20px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      background: #0d1017;
      overflow-x: auto;
    }

    .tab-btn {
      min-height: 40px;
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid transparent;
      background: transparent;
      color: #94a3b8;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 150ms ease, color 150ms ease;
    }

    .tab-btn:hover {
      color: #f8fafc;
      background: rgba(255, 255, 255, 0.05);
    }

    .tab-btn.active {
      background: #1a2130;
      color: #fbbf24;
      border-color: rgba(245, 158, 11, 0.35);
    }

    .panel-body {
      flex: 1;
      overflow-y: auto;
      padding: 20px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .toolbar {
      display: flex;
      gap: 10px;
      align-items: center;
    }

    .input,
    .textarea,
    .select {
      width: 100%;
      background: #0b0e15;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 8px;
      padding: 10px 12px;
      color: #f8fafc;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.45;
    }

    .textarea {
      min-height: 82px;
      resize: vertical;
    }

    .primary-btn {
      min-height: 40px;
      padding: 8px 16px;
      border-radius: 8px;
      border: 1px solid #d97706;
      background: #d97706;
      color: #0b0d12;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: background 150ms ease;
    }

    .primary-btn:hover:not(:disabled) {
      background: #f59e0b;
    }

    .primary-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .secondary-btn {
      min-height: 40px;
      padding: 8px 14px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.04);
      color: #e2e8f0;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .secondary-btn:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .danger-btn {
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(239, 68, 68, 0.35);
      background: rgba(239, 68, 68, 0.08);
      color: #fca5a5;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .danger-btn:hover {
      background: rgba(239, 68, 68, 0.18);
    }

    .filter-bar {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }

    .filter-btn {
      min-height: 34px;
      padding: 6px 12px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: transparent;
      color: #94a3b8;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .filter-btn.active {
      background: rgba(245, 158, 11, 0.14);
      border-color: rgba(245, 158, 11, 0.45);
      color: #fbbf24;
    }

    .form-box {
      padding: 16px;
      border-radius: 10px;
      background: #161b26;
      border: 1px solid rgba(255, 255, 255, 0.1);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .field-label {
      font-size: 12px;
      font-weight: 600;
      color: #cbd5e1;
    }

    .field-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .memory-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .memory-card {
      padding: 16px;
      border-radius: 10px;
      background: #151a24;
      border: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .memory-card.inactive {
      opacity: 0.62;
    }

    .memory-title {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: #f8fafc;
    }

    .memory-meta {
      font-size: 12px;
      color: #94a3b8;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }

    .memory-content {
      margin: 0;
      font-size: 14px;
      line-height: 1.55;
      color: #cbd5e1;
      white-space: pre-wrap;
    }

    .card-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 4px;
    }

    .small-btn {
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.04);
      color: #e2e8f0;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .small-btn:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .banner-error {
      padding: 10px 12px;
      border-radius: 8px;
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.35);
      color: #fca5a5;
      font-size: 13px;
    }

    .banner-success {
      padding: 10px 12px;
      border-radius: 8px;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: #6ee7b7;
      font-size: 13px;
    }

    .empty-state {
      padding: 28px 16px;
      text-align: center;
      color: #94a3b8;
      border: 1px dashed rgba(255, 255, 255, 0.14);
      border-radius: 10px;
      font-size: 14px;
    }

    .chat-container {
      display: flex;
      flex-direction: column;
      gap: 12px;
      height: 100%;
    }

    .quick-prompts {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .quick-btn {
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(245, 158, 11, 0.25);
      background: rgba(245, 158, 11, 0.08);
      color: #fde68a;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      text-align: left;
    }

    .quick-btn:hover {
      background: rgba(245, 158, 11, 0.16);
    }

    .chat-feed {
      flex: 1;
      min-height: 220px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      border-radius: 10px;
      background: #0b0e15;
      border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .chat-msg {
      padding: 10px 12px;
      border-radius: 8px;
      font-size: 14px;
      line-height: 1.5;
      max-width: 92%;
    }

    .chat-msg-text {
      white-space: pre-wrap;
    }

    .chat-msg.user {
      align-self: flex-end;
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }

    .chat-msg.assistant {
      align-self: flex-start;
      background: #171c28;
      color: #f1f5f9;
      border: 1px solid rgba(245, 158, 11, 0.25);
    }

    .chat-msg.system {
      align-self: center;
      background: rgba(16, 185, 129, 0.1);
      color: #6ee7b7;
      font-size: 12px;
      border: 1px solid rgba(16, 185, 129, 0.25);
    }

    .chat-msg-meta {
      font-size: 11px;
      color: #94a3b8;
      margin-bottom: 4px;
    }

    .chat-form {
      display: flex;
      gap: 8px;
    }

    .checkbox-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #cbd5e1;
      cursor: pointer;
    }

    @media (max-width: 600px) {
      .field-row {
        grid-template-columns: 1fr;
      }
    }
  `;

  willUpdate(changedProps: Map<string, unknown>) {
    if (changedProps.has('brainState') && this.brainState) {
      if (Object.keys(this.profileDraft).length === 0) {
        this.profileDraft = { ...this.brainState.profile };
      }
    }
    if (changedProps.has('open') && this.open && this.brainState) {
      this.profileDraft = { ...this.brainState.profile };
    }
  }

  private closeDrawer() {
    this.dispatchEvent(new CustomEvent('close-drawer', { bubbles: true, composed: true }));
  }

  private selectTab(tab: DrawerTab) {
    this.dispatchEvent(
      new CustomEvent('tab-change', {
        detail: { tab },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private openAddForm() {
    this.editingId = null;
    this.formTitle = '';
    this.formCategory = 'Custom';
    this.formContent = '';
    this.formActive = true;
    this.formError = '';
    this.formSuccess = '';
    this.showAddForm = true;
  }

  private startEditMemory(mem: BrainMemory) {
    this.editingId = mem.id;
    this.formTitle = mem.title;
    this.formCategory = mem.category;
    this.formContent = mem.content;
    this.formActive = mem.active;
    this.formError = '';
    this.formSuccess = '';
    this.showAddForm = true;
  }

  private async submitMemoryForm(e: Event) {
    e.preventDefault();
    this.formError = '';
    this.formSuccess = '';

    try {
      if (this.editingId) {
        await brainStore.updateMemory(this.editingId, {
          title: this.formTitle,
          category: this.formCategory,
          content: this.formContent,
          active: this.formActive,
        });
        this.formSuccess = 'Memory updated and synced to Jarvis brain.';
      } else {
        await brainStore.addMemory({
          title: this.formTitle,
          category: this.formCategory,
          content: this.formContent,
          active: this.formActive,
          source: 'manual',
        });
        this.formSuccess = 'Memory added and synced to Jarvis brain.';
      }
      this.showAddForm = false;
      this.editingId = null;
      this.formTitle = '';
      this.formContent = '';
    } catch (err) {
      this.formError = err instanceof Error ? err.message : 'Failed to save memory.';
    }
  }

  private async toggleMemoryActive(mem: BrainMemory) {
    try {
      await brainStore.updateMemory(mem.id, { active: !mem.active });
    } catch (err) {
      this.formError = err instanceof Error ? err.message : 'Failed to update memory.';
    }
  }

  private async removeMemory(mem: BrainMemory) {
    try {
      await brainStore.deleteMemory(mem.id);
      this.formSuccess = `Removed "${mem.title}" from brain.`;
    } catch (err) {
      this.formError = err instanceof Error ? err.message : 'Failed to delete memory.';
    }
  }

  private updateDraftField<K extends keyof BrainProfile>(
    key: K,
    value: BrainProfile[K],
  ) {
    this.profileDraft = {
      ...this.profileDraft,
      [key]: value,
    };
  }

  private async saveProfile(e: Event) {
    e.preventDefault();
    this.profileError = '';
    this.profileStatus = '';
    this.savingProfile = true;

    try {
      const updated = await brainStore.updateProfile(this.profileDraft);
      this.profileDraft = { ...updated };
      this.profileStatus = 'Saved to database — Jarvis brain updated immediately.';
    } catch (err) {
      this.profileError =
        err instanceof Error ? err.message : 'Failed to save profile.';
    } finally {
      this.savingProfile = false;
    }
  }

  private async restoreDefaultProfile() {
    this.profileError = '';
    this.profileStatus = '';
    try {
      await brainStore.resetToDefaults();
      this.profileDraft = { ...brainStore.getSnapshot().profile };
      this.profileStatus = 'Restored Awais IT Services defaults.';
    } catch (err) {
      this.profileError =
        err instanceof Error ? err.message : 'Failed to restore defaults.';
    }
  }

  private appendChatMessage(msg: Omit<ChatMessage, 'id' | 'timestamp'>) {
    this.dispatchEvent(
      new CustomEvent('append-chat', {
        detail: {
          ...msg,
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private async sendChatPrompt(textOverride?: string) {
    const prompt = (textOverride ?? this.chatInput).trim();
    if (!prompt || this.chatSending) return;

    this.chatError = '';
    if (!textOverride) this.chatInput = '';
    this.chatSending = true;

    this.appendChatMessage({ role: 'user', text: prompt });

    try {
      const currentSnapshot = brainStore.getSnapshot();
      const firstRes = await fetch('/api/jarvis-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: currentSnapshot.systemPrompt,
          input: prompt,
        }),
      });
      const firstData = await this.parseApiJson(firstRes);

      if (
        Array.isArray(firstData.functionCalls) &&
        firstData.functionCalls.length > 0
      ) {
        const resultSteps = [];
        for (const call of firstData.functionCalls) {
          const outcome = await executeBrainToolCall(
            call.name,
            call.arguments || {},
          );
          this.appendChatMessage({
            role: 'system',
            text: outcome.summary,
          });
          resultSteps.push({
            type: 'function_result',
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(outcome),
          });
        }

        const refreshedSnapshot = brainStore.getSnapshot();
        const followRes = await fetch('/api/jarvis-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: refreshedSnapshot.systemPrompt,
            input: [
              {
                type: 'user_input',
                content: [{ type: 'text', text: prompt }],
              },
              ...(firstData.steps || []),
              ...resultSteps,
            ],
          }),
        });
        const followData = await this.parseApiJson(followRes);
        this.appendChatMessage({
          role: 'assistant',
          text: followData.outputText || 'Updated in database.',
        });
      } else {
        this.appendChatMessage({
          role: 'assistant',
          text: firstData.outputText || currentSnapshot.profile.greetingMessage,
        });
      }
    } catch (err) {
      this.chatError =
        err instanceof Error ? err.message : 'Unable to reach Jarvis right now.';
    } finally {
      this.chatSending = false;
    }
  }

  private async parseApiJson(res: Response): Promise<any> {
    const raw = await res.text();
    let parsed: any = {};
    try {
      parsed = raw ? JSON.parse(raw) : {};
    } catch {
      parsed = {};
    }
    if (!res.ok) {
      throw new Error(
        parsed?.error ||
          `Jarvis server returned HTTP ${res.status}. Check that /api routes and GEMINI_API_KEY are configured.`,
      );
    }
    return parsed;
  }

  private renderMemoriesTab() {
    const memories = this.brainState?.memories ?? [];
    const filtered = filterMemories(
      memories,
      this.searchQuery,
      this.categoryFilter,
    );

    return html`
      <div class="toolbar">
        <input
          type="search"
          class="input"
          aria-label="Search memories"
          placeholder="Search brain memories..."
          .value=${this.searchQuery}
          @input=${(e: Event) => {
            this.searchQuery = (e.target as HTMLInputElement).value;
          }}
        />
        <button
          type="button"
          class="primary-btn"
          @click=${this.openAddForm}>
          + Add Memory
        </button>
      </div>

      <div class="filter-bar" role="group" aria-label="Filter memories by category">
        ${(['All', ...MEMORY_CATEGORIES] as const).map(
          (cat) => html`
            <button
              type="button"
              class="filter-btn ${this.categoryFilter === cat ? 'active' : ''}"
              @click=${() => {
                this.categoryFilter = cat;
              }}>
              ${cat}
            </button>
          `,
        )}
      </div>

      ${this.formError
        ? html`<div class="banner-error" role="alert">${this.formError}</div>`
        : ''}
      ${this.formSuccess
        ? html`<div class="banner-success">${this.formSuccess}</div>`
        : ''}

      ${this.showAddForm
        ? html`
            <form class="form-box" @submit=${this.submitMemoryForm}>
              <div class="field-row">
                <div class="field-group">
                  <label class="field-label" for="mem-title">Memory Title</label>
                  <input
                    id="mem-title"
                    class="input"
                    type="text"
                    maxlength=${BRAIN_LIMITS.memoryTitleMax}
                    placeholder="e.g. NADRA FRC Service"
                    .value=${this.formTitle}
                    @input=${(e: Event) => {
                      this.formTitle = (e.target as HTMLInputElement).value;
                    }}
                  />
                </div>
                <div class="field-group">
                  <label class="field-label" for="mem-cat">Category</label>
                  <select
                    id="mem-cat"
                    class="select"
                    .value=${this.formCategory}
                    @change=${(e: Event) => {
                      this.formCategory = (e.target as HTMLSelectElement)
                        .value as MemoryCategory;
                    }}>
                    ${MEMORY_CATEGORIES.map(
                      (c) => html`<option value=${c}>${c}</option>`,
                    )}
                  </select>
                </div>
              </div>

              <div class="field-group">
                <label class="field-label" for="mem-content">
                  Knowledge / Instruction
                </label>
                <textarea
                  id="mem-content"
                  class="textarea"
                  maxlength=${BRAIN_LIMITS.memoryContentMax}
                  placeholder="Write what Jarvis should remember and tell clients..."
                  .value=${this.formContent}
                  @input=${(e: Event) => {
                    this.formContent = (e.target as HTMLTextAreaElement).value;
                  }}></textarea>
              </div>

              <label class="checkbox-row">
                <input
                  type="checkbox"
                  .checked=${this.formActive}
                  @change=${(e: Event) => {
                    this.formActive = (e.target as HTMLInputElement).checked;
                  }}
                />
                Active in Jarvis live brain
              </label>

              <div class="card-actions">
                <button type="submit" class="primary-btn">
                  ${this.editingId ? 'Update Memory' : 'Save to Brain'}
                </button>
                <button
                  type="button"
                  class="secondary-btn"
                  @click=${() => {
                    this.showAddForm = false;
                    this.editingId = null;
                    this.formError = '';
                  }}>
                  Cancel
                </button>
              </div>
            </form>
          `
        : ''}

      <div class="memory-list" data-testid="memory-list">
        ${filtered.length === 0
          ? html`
              <div class="empty-state">
                No memories match your filter. Add a new memory to teach Jarvis.
              </div>
            `
          : filtered.map(
              (mem) => html`
                <article
                  class="memory-card ${mem.active ? '' : 'inactive'}"
                  data-testid="memory-card">
                  <h3 class="memory-title">${mem.title}</h3>
                  <div class="memory-meta">
                    <span>${mem.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>${mem.active ? 'Active in Brain' : 'Paused'}</span>
                    <span aria-hidden="true">·</span>
                    <span>Source: ${mem.source}</span>
                  </div>
                  <p class="memory-content">${mem.content}</p>
                  <div class="card-actions">
                    <button
                      type="button"
                      class="small-btn"
                      aria-label="${mem.active ? 'Pause' : 'Activate'} '${mem.title}'"
                      @click=${() => this.toggleMemoryActive(mem)}>
                      ${mem.active ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      class="small-btn"
                      aria-label="Edit '${mem.title}'"
                      @click=${() => this.startEditMemory(mem)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      class="danger-btn"
                      aria-label="Delete '${mem.title}'"
                      @click=${() => this.removeMemory(mem)}>
                      Delete
                    </button>
                  </div>
                </article>
              `,
            )}
      </div>
    `;
  }

  private renderProfileTab() {
    const p = this.profileDraft;
    return html`
      <form class="form-box" @submit=${this.saveProfile}>
        ${this.profileError
          ? html`<div class="banner-error" role="alert">${this.profileError}</div>`
          : ''}
        ${this.profileStatus
          ? html`<div class="banner-success">${this.profileStatus}</div>`
          : ''}

        <div class="field-row">
          <div class="field-group">
            <label class="field-label" for="prof-assistant">Assistant Name</label>
            <input
              id="prof-assistant"
              class="input"
              type="text"
              .value=${p.assistantName ?? ''}
              @input=${(e: Event) =>
                this.updateDraftField(
                  'assistantName',
                  (e.target as HTMLInputElement).value,
                )}
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="prof-company">Company / Office</label>
            <input
              id="prof-company"
              class="input"
              type="text"
              .value=${p.companyName ?? ''}
              @input=${(e: Event) =>
                this.updateDraftField(
                  'companyName',
                  (e.target as HTMLInputElement).value,
                )}
            />
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="prof-owner">Owner / Creator Name</label>
          <input
            id="prof-owner"
            class="input"
            type="text"
            .value=${p.ownerName ?? ''}
            @input=${(e: Event) =>
              this.updateDraftField(
                'ownerName',
                (e.target as HTMLInputElement).value,
              )}
          />
        </div>

        <div class="field-group">
          <label class="field-label" for="prof-greeting">Greeting Message</label>
          <textarea
            id="prof-greeting"
            class="textarea"
            .value=${p.greetingMessage ?? ''}
            @input=${(e: Event) =>
              this.updateDraftField(
                'greetingMessage',
                (e.target as HTMLTextAreaElement).value,
              )}></textarea>
        </div>

        <div class="field-group">
          <label class="field-label" for="prof-creator">
            Creator Story (When asked who made Jarvis)
          </label>
          <textarea
            id="prof-creator"
            class="textarea"
            .value=${p.creatorStory ?? ''}
            @input=${(e: Event) =>
              this.updateDraftField(
                'creatorStory',
                (e.target as HTMLTextAreaElement).value,
              )}></textarea>
        </div>

        <div class="field-group">
          <label class="field-label" for="prof-services">
            Government & Legal Services
          </label>
          <textarea
            id="prof-services"
            class="textarea"
            .value=${p.servicesSummary ?? ''}
            @input=${(e: Event) =>
              this.updateDraftField(
                'servicesSummary',
                (e.target as HTMLTextAreaElement).value,
              )}></textarea>
        </div>

        <div class="field-row">
          <div class="field-group">
            <label class="field-label" for="prof-fee">Minimum Fee (PKR)</label>
            <input
              id="prof-fee"
              class="input mono"
              type="number"
              min="0"
              .value=${String(p.minimumFeePkr ?? 500)}
              @input=${(e: Event) =>
                this.updateDraftField(
                  'minimumFeePkr',
                  Number((e.target as HTMLInputElement).value),
                )}
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="prof-hours">Office Hours</label>
            <input
              id="prof-hours"
              class="input"
              type="text"
              .value=${p.officeHours ?? ''}
              @input=${(e: Event) =>
                this.updateDraftField(
                  'officeHours',
                  (e.target as HTMLInputElement).value,
                )}
            />
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="prof-fee-policy">Fee Policy</label>
          <input
            id="prof-fee-policy"
            class="input"
            type="text"
            .value=${p.feePolicy ?? ''}
            @input=${(e: Event) =>
              this.updateDraftField(
                'feePolicy',
                (e.target as HTMLInputElement).value,
              )}
          />
        </div>

        <div class="field-row">
          <div class="field-group">
            <label class="field-label" for="prof-email">Contact Email</label>
            <input
              id="prof-email"
              class="input mono"
              type="email"
              .value=${p.contactEmail ?? ''}
              @input=${(e: Event) =>
                this.updateDraftField(
                  'contactEmail',
                  (e.target as HTMLInputElement).value,
                )}
            />
          </div>
          <div class="field-group">
            <label class="field-label" for="prof-phone">Contact Phone</label>
            <input
              id="prof-phone"
              class="input mono"
              type="text"
              .value=${p.contactPhone ?? ''}
              @input=${(e: Event) =>
                this.updateDraftField(
                  'contactPhone',
                  (e.target as HTMLInputElement).value,
                )}
            />
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="prof-style">Language & Tone Style</label>
          <input
            id="prof-style"
            class="input"
            type="text"
            .value=${p.languageStyle ?? ''}
            @input=${(e: Event) =>
              this.updateDraftField(
                'languageStyle',
                (e.target as HTMLInputElement).value,
              )}
          />
        </div>

        <div class="card-actions">
          <button
            type="submit"
            class="primary-btn"
            ?disabled=${this.savingProfile}>
            ${this.savingProfile ? 'Saving...' : 'Save Profile to Brain'}
          </button>
          <button
            type="button"
            class="secondary-btn"
            @click=${this.restoreDefaultProfile}>
            Restore Defaults
          </button>
        </div>
      </form>
    `;
  }

  private renderChatTab() {
    return html`
      <div class="chat-container">
        <div class="quick-prompts" aria-label="Quick test questions">
          ${QUICK_PROMPTS.map(
            (q) => html`
              <button
                type="button"
                class="quick-btn"
                @click=${() => this.sendChatPrompt(q)}>
                ${q}
              </button>
            `,
          )}
        </div>

        ${this.chatError
          ? html`<div class="banner-error" role="alert">${this.chatError}</div>`
          : ''}

        <div class="chat-feed" data-testid="chat-feed">
          ${this.chatMessages.length === 0
            ? html`
                <div class="empty-state">
                  Ask Jarvis anything in Urdu, Roman Urdu, or English — or tell
                  Jarvis to remember a new fact in the database.
                </div>
              `
            : this.chatMessages.map(
                (m) => html`
                  <div class="chat-msg ${m.role}">
                    <div class="chat-msg-meta">
                      ${m.role === 'user'
                        ? 'You'
                        : m.role === 'assistant'
                          ? this.brainState?.profile.assistantName || 'Jarvis'
                          : 'Database Sync'} · <span class="mono">${m.timestamp}</span>
                    </div>
                    <div class="chat-msg-text">${m.text}</div>
                  </div>
                `,
              )}
        </div>

        <form
          class="chat-form"
          @submit=${(e: Event) => {
            e.preventDefault();
            this.sendChatPrompt();
          }}>
          <input
            type="text"
            class="input"
            aria-label="Ask Jarvis or teach a new memory"
            placeholder="Ask Jarvis or say 'Yaad rakho...'"
            .value=${this.chatInput}
            @input=${(e: Event) => {
              this.chatInput = (e.target as HTMLInputElement).value;
            }}
          />
          <button
            type="submit"
            class="primary-btn"
            ?disabled=${this.chatSending || !this.chatInput.trim()}>
            ${this.chatSending ? 'Thinking...' : 'Send'}
          </button>
        </form>
      </div>
    `;
  }

  render() {
    const memoriesCount = this.brainState?.memories?.length ?? 0;
    const activeCount =
      this.brainState?.memories?.filter((m) => m.active).length ?? 0;
    const storageLabel =
      this.brainState?.storageMode === 'cloud'
        ? 'Cloud Firestore Synced'
        : 'Local Brain Active (Sign in for Cloud Sync)';

    return html`
      <div
        class="backdrop ${this.open ? 'open' : ''}"
        @click=${this.closeDrawer}></div>

      <aside
        class="panel ${this.open ? 'open' : ''}"
        role="dialog"
        aria-modal="true"
        aria-hidden=${!this.open}
        aria-label="Jarvis Brain Vault">
        <div class="panel-header">
          <div class="header-title-group">
            <h2 class="panel-title">Jarvis Brain Vault</h2>
            <p class="panel-meta">
              <span>${storageLabel}</span>
              <span aria-hidden="true">·</span>
              <span class="mono">${activeCount}/${memoriesCount} active</span>
              <span aria-hidden="true">·</span>
              <span class="mono">${this.brainState?.revision ?? 'rev-init'}</span>
            </p>
          </div>
          <button
            type="button"
            class="close-btn"
            aria-label="Close Brain Vault"
            @click=${this.closeDrawer}>
            Close
          </button>
        </div>

        <div class="tabs" role="tablist" aria-label="Brain Vault sections">
          <button
            type="button"
            role="tab"
            aria-selected=${this.activeTab === 'memories'}
            class="tab-btn ${this.activeTab === 'memories' ? 'active' : ''}"
            @click=${() => this.selectTab('memories')}>
            Memories (${memoriesCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected=${this.activeTab === 'profile'}
            class="tab-btn ${this.activeTab === 'profile' ? 'active' : ''}"
            @click=${() => this.selectTab('profile')}>
            Owner & Office
          </button>
          <button
            type="button"
            role="tab"
            aria-selected=${this.activeTab === 'chat'}
            class="tab-btn ${this.activeTab === 'chat' ? 'active' : ''}"
            @click=${() => this.selectTab('chat')}>
            Ask Jarvis
          </button>
        </div>

        <div class="panel-body">
          ${this.activeTab === 'memories'
            ? this.renderMemoriesTab()
            : this.activeTab === 'profile'
              ? this.renderProfileTab()
              : this.renderChatTab()}
        </div>
      </aside>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'jarvis-brain-drawer': JarvisBrainDrawer;
  }
}
