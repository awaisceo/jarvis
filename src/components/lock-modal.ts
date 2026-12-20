import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { verifyLockPassword } from '../lib/companionLogic';

@customElement('jarvis-lock-modal')
export class JarvisLockModal extends LitElement {
  @property({ type: Boolean }) open = false;
  @property({ type: String }) assistantName = 'Jarvis';
  @property({ type: String }) companyName = 'AWAIS IT SERVICES';

  @state() private password = '';
  @state() private error = '';
  @state() private showPassword = false;

  static styles = css`
    :host {
      display: block;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    }

    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgba(5, 7, 11, 0.78);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .backdrop.open {
      opacity: 1;
      pointer-events: auto;
    }

    .dialog {
      width: min(400px, 100%);
      background: #10141d;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 24px;
      color: #f8fafc;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
    }

    .icon-wrap {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.35);
      color: #fbbf24;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 14px;
    }

    h2 {
      margin: 0 0 6px;
      font-size: 19px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    p {
      margin: 0 0 18px;
      font-size: 13px;
      line-height: 1.5;
      color: #94a3b8;
    }

    .field-label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #cbd5e1;
      margin-bottom: 6px;
    }

    .input-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .input {
      flex: 1;
      min-height: 44px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: #0b0d12;
      color: #f8fafc;
      font-family: 'JetBrains Mono', ui-monospace, monospace;
      font-size: 14px;
    }

    .input:focus-visible {
      outline: 2px solid #f59e0b;
      outline-offset: 1px;
    }

    .toggle-btn {
      min-height: 44px;
      padding: 0 12px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.05);
      color: #cbd5e1;
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .toggle-btn:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    .error-msg {
      margin-top: 10px;
      padding: 8px 12px;
      border-radius: 8px;
      background: rgba(127, 29, 29, 0.55);
      border: 1px solid rgba(248, 113, 113, 0.45);
      color: #fecaca;
      font-size: 13px;
    }

    .actions {
      margin-top: 18px;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }

    .btn {
      min-height: 42px;
      padding: 8px 16px;
      border-radius: 8px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background 150ms ease;
    }

    .btn.secondary {
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #e2e8f0;
    }

    .btn.secondary:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    .btn.primary {
      background: #d97706;
      border: 1px solid #f59e0b;
      color: #0b0d12;
    }

    .btn.primary:hover {
      background: #f59e0b;
    }

    button:focus-visible {
      outline: 2px solid #f59e0b;
      outline-offset: 2px;
    }
  `;

  updated(changed: Map<string, unknown>) {
    if (changed.has('open') && this.open) {
      this.password = '';
      this.error = '';
      this.showPassword = false;
      requestAnimationFrame(() => {
        const input = this.shadowRoot?.querySelector(
          '#lock-password-input',
        ) as HTMLInputElement | null;
        input?.focus();
      });
    }
  }

  private close() {
    this.error = '';
    this.password = '';
    this.dispatchEvent(
      new CustomEvent('close-lock', { bubbles: true, composed: true }),
    );
  }

  private handleSubmit(e: Event) {
    e.preventDefault();
    if (!this.password.trim()) {
      this.error = 'Please enter the lock password.';
      return;
    }
    if (!verifyLockPassword(this.password)) {
      this.error = 'Incorrect password. Access denied.';
      return;
    }
    this.error = '';
    this.password = '';
    this.dispatchEvent(
      new CustomEvent('unlock-success', { bubbles: true, composed: true }),
    );
  }

  render() {
    if (!this.open) return html``;

    return html`
      <div
        class="backdrop open"
        @click=${(e: Event) => {
          if (e.target === e.currentTarget) this.close();
        }}>
        <div
          class="dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lock-modal-title">
          <div class="icon-wrap" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
              <path
                d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z"
              />
            </svg>
          </div>
          <h2 id="lock-modal-title">Unlock ${this.assistantName} Controls</h2>
          <p>
            ${this.companyName} controls, Brain Vault, and conversation history
            are locked. Enter the password to unlock.
          </p>

          <form @submit=${this.handleSubmit}>
            <label class="field-label" for="lock-password-input">Password</label>
            <div class="input-row">
              <input
                id="lock-password-input"
                class="input"
                type=${this.showPassword ? 'text' : 'password'}
                autocomplete="current-password"
                placeholder="Enter password"
                .value=${this.password}
                @input=${(e: Event) => {
                  this.password = (e.target as HTMLInputElement).value;
                  if (this.error) this.error = '';
                }}
              />
              <button
                type="button"
                class="toggle-btn"
                aria-label=${this.showPassword ? 'Hide password' : 'Show password'}
                @click=${() => {
                  this.showPassword = !this.showPassword;
                }}>
                ${this.showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            ${this.error
              ? html`<div class="error-msg" role="alert">${this.error}</div>`
              : ''}

            <div class="actions">
              <button type="button" class="btn secondary" @click=${this.close}>
                Cancel
              </button>
              <button type="submit" class="btn primary">Unlock</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'jarvis-lock-modal': JarvisLockModal;
  }
}
