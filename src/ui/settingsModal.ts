import './settingsModal.css';

export type SettingsTab = 'controls' | 'graphics' | 'audio' | 'account' | 'other';

export interface SettingsModalController {
  setTab(tab: SettingsTab): void;
  getTab(): SettingsTab;
  syncControls(): void;
}

const TABS: ReadonlyArray<{ id: SettingsTab; label: string }> = [
  { id: 'controls', label: 'Controls' },
  { id: 'graphics', label: 'Graphics' },
  { id: 'audio', label: 'Audio' },
  { id: 'account', label: 'Account' },
  { id: 'other', label: 'Other' },
];

function boolSwitchHtml(inputId: string, ariaLabel: string, checked = false): string {
  return `
    <input id="${inputId}" type="checkbox" class="sr-only"${checked ? ' checked' : ''}>
    <div class="settings-segment settings-segment--bool" data-bool-for="${inputId}" role="group" aria-label="${ariaLabel}">
      <button type="button" class="settings-seg-btn" data-bool-val="on" aria-pressed="${checked ? 'true' : 'false'}">ON</button>
      <button type="button" class="settings-seg-btn" data-bool-val="off" aria-pressed="${checked ? 'false' : 'true'}">OFF</button>
    </div>
  `;
}

function choicePillsHtml(
  selectId: string,
  ariaLabel: string,
  options: ReadonlyArray<{ value: string; label: string }>,
): string {
  return `
    <select id="${selectId}" class="sr-only" aria-label="${ariaLabel}">
      ${options.map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}
    </select>
    <div class="settings-segment" data-choice-for="${selectId}" role="group" aria-label="${ariaLabel}">
      ${options.map((o, idx) => `<button type="button" class="settings-seg-btn" data-choice-val="${o.value}" aria-pressed="${idx === 0 ? 'true' : 'false'}">${o.label}</button>`).join('')}
    </div>
  `;
}

export function renderSettingsModalHtml(opts: {
  hudMinPct: number;
  hudMaxPct: number;
  hudDefaultPct: number;
}): string {
  return `
    <dialog id="settings-modal" class="settings-dialog" aria-labelledby="settings-title">
      <div class="settings-shell">
        <header class="settings-header">
          <div class="settings-title-wrap">
            <h2 id="settings-title" class="settings-title">Settings</h2>
          </div>
          <button id="settings-close" type="button" class="settings-close-btn" aria-label="Close settings">×</button>
        </header>

        <div class="settings-body">
          <nav class="settings-nav" role="tablist" aria-label="Settings categories">
            ${TABS.map((t, idx) => `
              <button
                type="button"
                id="settings-tab-${t.id}"
                class="settings-tab"
                role="tab"
                data-settings-tab="${t.id}"
                data-sfx="ui_tab-switch"
                aria-selected="${idx === 0 ? 'true' : 'false'}"
                aria-controls="settings-panel-${t.id}"
                tabindex="${idx === 0 ? '0' : '-1'}"
              >${t.label}</button>
            `).join('')}
          </nav>

          <div class="settings-content-card">
            <div class="settings-panels">
              <!-- CONTROLS -->
              <section id="settings-panel-controls" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-controls" data-settings-panel="controls">
                <div class="settings-section">
                  <h3 class="settings-section-title">Input Mode</h3>
                  <div class="settings-row">
                    <div class="settings-label-group">
                      <span class="settings-label">Party Controls</span>
                    </div>
                    ${choicePillsHtml('settings-field-input', 'Party Controls', [
                      { value: 'controller', label: 'Controller' },
                      { value: 'desktop', label: 'Desktop' },
                    ])}
                  </div>
                  <p id="settings-field-help" class="settings-note"></p>
                </div>

                <div class="settings-section">
                  <h3 class="settings-section-title">Combat Aim</h3>
                  <div class="settings-row">
                    <div class="settings-label-group">
                      <span class="settings-label">Target Snap</span>
                      <span class="settings-sub">Desktop aim locks onto nearby enemies.</span>
                    </div>
                    ${boolSwitchHtml('settings-target-snap', 'Target Snap (Desktop Aim)', true)}
                  </div>
                  <div class="settings-row" id="settings-quick-cast-row" hidden>
                    <div class="settings-label-group">
                      <span class="settings-label">Quick Cast</span>
                      <span class="settings-sub">Skill hotkeys cast immediately at the cursor.</span>
                    </div>
                    ${boolSwitchHtml('settings-quick-cast', 'Quick Cast', false)}
                  </div>
                </div>
              </section>

              <!-- GRAPHICS -->
              <section id="settings-panel-graphics" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-graphics" data-settings-panel="graphics" hidden>
                <div class="settings-section">
                  <h3 class="settings-section-title">Display</h3>
                  <div class="settings-row">
                    <div class="settings-label-group">
                      <span class="settings-label">Crypt Zoom</span>
                    </div>
                    ${choicePillsHtml('settings-zoom-select', 'Crypt Zoom', [
                      { value: 'auto', label: 'Auto' },
                      { value: '1', label: '1×' },
                      { value: '2', label: '2×' },
                      { value: '3', label: '3×' },
                    ])}
                  </div>

                  <div class="settings-row settings-row--slider">
                    <div class="settings-label-group">
                      <span class="settings-label">HUD Size</span>
                      <span class="settings-sub">Party cards &amp; skill bar scale</span>
                    </div>
                    <div class="settings-slider-wrap">
                      <input
                        id="settings-hud-scale"
                        class="settings-slider"
                        type="range"
                        min="${opts.hudMinPct}"
                        max="${opts.hudMaxPct}"
                        step="5"
                        value="${opts.hudDefaultPct}"
                        aria-label="HUD Size (Party and Skills)"
                      >
                    </div>
                    <div class="settings-slider-readout">
                      <strong id="settings-hud-scale-val" class="settings-value">${opts.hudDefaultPct}%</strong>
                      <button id="settings-hud-scale-reset" type="button" class="settings-btn settings-btn--ghost">Reset</button>
                    </div>
                  </div>

                  <div class="settings-row" id="settings-desktop-fullscreen-row" hidden>
                    <div class="settings-label-group">
                      <span class="settings-label">Fullscreen</span>
                      <span class="settings-sub">Shortcut: F11 or Alt+Enter</span>
                    </div>
                    ${boolSwitchHtml('settings-desktop-fullscreen', 'Fullscreen', false)}
                  </div>
                </div>

                <div class="settings-section">
                  <h3 class="settings-section-title">Rendering &amp; Diagnostics</h3>
                  <div class="settings-row" title="Renders 125%, 150% and 250% map zoom at the next whole zoom, then shrinks it. Every pixel is the same size, but it draws up to 2.6× more pixels.">
                    <div class="settings-label-group">
                      <span class="settings-label">Sharp Pixels (125–250% Zoom)</span>
                      <span class="settings-sub">Crisper fractional zoom pixels (heavier GPU load).</span>
                    </div>
                    ${boolSwitchHtml('settings-crisp-zoom', 'Sharp Pixels at 125-250% Zoom', false)}
                  </div>
                  <div class="settings-row">
                    <div class="settings-label-group">
                      <span class="settings-label">Show FPS &amp; Ping</span>
                      <span class="settings-sub">Display performance readout in the HUD.</span>
                    </div>
                    ${boolSwitchHtml('settings-show-fps', 'Show FPS and Ping', false)}
                  </div>
                </div>
              </section>

              <!-- AUDIO -->
              <section id="settings-panel-audio" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-audio" data-settings-panel="audio" hidden>
                <div class="settings-section">
                  <h3 class="settings-section-title">Audio Settings</h3>
                  <div class="settings-row settings-row--slider">
                    <div class="settings-label-group">
                      <span class="settings-label">Master Volume</span>
                    </div>
                    <div class="settings-slider-wrap">
                      <input id="settings-sound-master" class="settings-slider" type="range" min="0" max="100" step="5" aria-label="Master volume">
                    </div>
                    <div class="settings-slider-readout">
                      <strong id="settings-sound-master-val" class="settings-value">0%</strong>
                    </div>
                  </div>

                  <div class="settings-row">
                    <div class="settings-label-group">
                      <span class="settings-label">Mute All Sound</span>
                    </div>
                    ${boolSwitchHtml('settings-sound-muted', 'Mute All Sound', false)}
                  </div>
                </div>

                <div class="settings-section">
                  <h3 class="settings-section-title">Audio Balance</h3>
                  ${([
                    { key: 'music', label: 'Music Volume', aria: 'Music volume' },
                    { key: 'effects', label: 'SFX Volume', aria: 'Game effects volume' },
                    { key: 'ui', label: 'Interface Volume', aria: 'Interface volume' },
                  ] as const).map((item) => `
                  <div class="settings-row settings-row--slider">
                    <div class="settings-label-group">
                      <span class="settings-label">${item.label}</span>
                    </div>
                    <div class="settings-slider-wrap">
                      <input id="settings-sound-${item.key}" class="settings-slider" type="range" min="0" max="100" step="5" aria-label="${item.aria}">
                    </div>
                    <div class="settings-slider-readout">
                      <strong id="settings-sound-${item.key}-val" class="settings-value">0%</strong>
                    </div>
                  </div>`).join('')}
                </div>
              </section>

              <!-- ACCOUNT -->
              <section id="settings-panel-account" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-account" data-settings-panel="account" hidden>
                <div class="settings-section">
                  <h3 class="settings-section-title">Player Profile</h3>
                  <div class="settings-row settings-row--stacked">
                    <label class="settings-label" for="settings-name-input">Player Name</label>
                    <div class="settings-name-group">
                      <input id="settings-name-input" class="settings-text-input" type="text" maxlength="24" placeholder="Enter name">
                      <button id="settings-save-name" class="settings-btn settings-btn--primary" type="button">Save</button>
                    </div>
                  </div>
                  <div class="settings-row">
                    <span class="settings-label">Player UID</span>
                    <strong id="settings-uid-val" class="settings-info-val">UID #000000</strong>
                  </div>
                  <div class="settings-row">
                    <span class="settings-label">Adventurer Rank</span>
                    <strong id="settings-rank-val" class="settings-info-val">Rank 1 · Lantern Initiate</strong>
                  </div>
                </div>

                <div class="settings-section" id="settings-account-section">
                  <h3 class="settings-section-title">Cloud Sync &amp; Account</h3>
                  <p class="settings-note" id="settings-account-summary">Local Guest Mode</p>
                  <div class="settings-action-row" id="settings-account-actions">
                    <button id="settings-sync-now" type="button" class="settings-btn settings-btn--primary" hidden>Sync Cloud Save</button>
                    <button id="settings-sign-in" type="button" class="settings-btn settings-btn--primary" hidden>Sign In</button>
                    <button id="settings-sign-up" type="button" class="settings-btn" hidden>Create Account</button>
                    <button id="settings-sign-out" type="button" class="settings-btn settings-btn--danger" hidden>Sign Out</button>
                    <button id="settings-sign-out-local" type="button" class="settings-btn settings-btn--danger" hidden>Sign Out Without Syncing</button>
                  </div>
                </div>
              </section>

              <!-- OTHER -->
              <section id="settings-panel-other" class="settings-panel" role="tabpanel" aria-labelledby="settings-tab-other" data-settings-panel="other" hidden>
                <div class="settings-section">
                  <h3 class="settings-section-title">Gameplay</h3>
                  <div class="settings-row">
                    <div class="settings-label-group">
                      <span class="settings-label">Disable Home Raids</span>
                      <span class="settings-sub">Pause incoming raids on Emberstead.</span>
                    </div>
                    ${boolSwitchHtml('settings-raids-disabled', 'Disable Home Raids', false)}
                  </div>
                </div>

                <div class="settings-section">
                  <h3 class="settings-section-title">Beginner Guide &amp; Save Data</h3>
                  <p class="settings-note">Progress is saved locally in this browser. Export a backup to transfer devices or replay the spotlight guide.</p>
                  <div class="settings-action-row">
                    <button id="settings-replay-tutorial" type="button" class="settings-btn">Replay Tutorial</button>
                    <button id="settings-export-save" type="button" class="settings-btn">Export Save</button>
                    <button id="settings-import-save" type="button" class="settings-btn">Import Save</button>
                    <button id="settings-reset-save" type="button" class="settings-btn settings-btn--danger">Reset Save</button>
                    <input id="settings-import-file" type="file" accept="application/json,.json" hidden>
                  </div>
                </div>

                <fieldset class="settings-section" id="settings-desktop-section" hidden>
                  <h3 class="settings-section-title">Desktop App</h3>
                  <p class="settings-note" id="settings-desktop-patch-info">Checking patch info…</p>
                  <div class="settings-action-row">
                    <button id="settings-desktop-update" type="button" class="settings-btn">Check for Updates</button>
                    <button id="settings-desktop-quit" type="button" class="settings-btn settings-btn--danger">Quit Game</button>
                  </div>
                </fieldset>
              </section>
            </div>

            <footer class="settings-card-footer">
              <p id="settings-status" class="save-state" role="status"></p>
              <p class="settings-version-tag" id="settings-version"></p>
            </footer>
          </div>
        </div>
      </div>
    </dialog>
  `;
}

export function enhanceSettingsModal(modal: HTMLDialogElement): SettingsModalController {
  const tabButtons = [...modal.querySelectorAll<HTMLButtonElement>('[data-settings-tab]')];
  const panels = [...modal.querySelectorAll<HTMLElement>('[data-settings-panel]')];
  const sliders = [...modal.querySelectorAll<HTMLInputElement>('input.settings-slider')];
  const boolGroups = [...modal.querySelectorAll<HTMLElement>('[data-bool-for]')];
  const choiceGroups = [...modal.querySelectorAll<HTMLElement>('[data-choice-for]')];
  let activeTab: SettingsTab = 'controls';

  const setTab = (tab: SettingsTab) => {
    activeTab = tab;
    for (const btn of tabButtons) {
      const selected = btn.dataset.settingsTab === tab;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.tabIndex = selected ? 0 : -1;
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.settingsPanel !== tab;
    }
    const scrollBox = modal.querySelector<HTMLElement>('.settings-panels');
    if (scrollBox) scrollBox.scrollTop = 0;
  };

  const syncSlider = (slider: HTMLInputElement) => {
    const min = Number(slider.min || 0);
    const max = Number(slider.max || 100);
    const val = Number(slider.value || 0);
    const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    slider.style.setProperty('--fill-pct', `${pct}%`);
  };

  const syncBoolGroup = (group: HTMLElement) => {
    const id = group.dataset.boolFor;
    const input = id ? modal.querySelector<HTMLInputElement>(`#${id}`) : null;
    if (!input) return;
    const onBtn = group.querySelector<HTMLButtonElement>('[data-bool-val="on"]');
    const offBtn = group.querySelector<HTMLButtonElement>('[data-bool-val="off"]');
    if (onBtn) {
      onBtn.setAttribute('aria-pressed', input.checked ? 'true' : 'false');
      onBtn.disabled = input.disabled;
    }
    if (offBtn) {
      offBtn.setAttribute('aria-pressed', input.checked ? 'false' : 'true');
      offBtn.disabled = input.disabled;
    }
  };

  const syncChoiceGroup = (group: HTMLElement) => {
    const id = group.dataset.choiceFor;
    const select = id ? modal.querySelector<HTMLSelectElement>(`#${id}`) : null;
    if (!select) return;
    for (const btn of group.querySelectorAll<HTMLButtonElement>('[data-choice-val]')) {
      btn.setAttribute('aria-pressed', btn.dataset.choiceVal === select.value ? 'true' : 'false');
      btn.disabled = select.disabled;
    }
  };

  const syncControls = () => {
    for (const slider of sliders) syncSlider(slider);
    for (const group of boolGroups) syncBoolGroup(group);
    for (const group of choiceGroups) syncChoiceGroup(group);
  };

  // Tab click & keyboard navigation
  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.settingsTab as SettingsTab | undefined;
      if (id) setTab(id);
    });
    btn.addEventListener('keydown', (event) => {
      const idx = tabButtons.indexOf(btn);
      let next = -1;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (idx + 1) % tabButtons.length;
      else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (idx - 1 + tabButtons.length) % tabButtons.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabButtons.length - 1;
      if (next >= 0) {
        event.preventDefault();
        const target = tabButtons[next]!;
        const id = target.dataset.settingsTab as SettingsTab | undefined;
        if (id) setTab(id);
        target.focus();
      }
    });
  }

  // Live slider track fill
  for (const slider of sliders) {
    slider.addEventListener('input', () => syncSlider(slider));
    slider.addEventListener('change', () => syncSlider(slider));
  }

  // Segmented ON / OFF switch wiring
  for (const group of boolGroups) {
    const id = group.dataset.boolFor;
    const input = id ? modal.querySelector<HTMLInputElement>(`#${id}`) : null;
    if (!input) continue;
    input.addEventListener('change', () => syncBoolGroup(group));
    group.addEventListener('click', (event) => {
      const btn = (event.target as Element | null)?.closest<HTMLButtonElement>('[data-bool-val]');
      if (!btn || input.disabled) return;
      const want = btn.dataset.boolVal === 'on';
      if (input.checked === want) return;
      input.checked = want;
      syncBoolGroup(group);
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  // Segmented choice pills wiring
  for (const group of choiceGroups) {
    const id = group.dataset.choiceFor;
    const select = id ? modal.querySelector<HTMLSelectElement>(`#${id}`) : null;
    if (!select) continue;
    select.addEventListener('change', () => syncChoiceGroup(group));
    group.addEventListener('click', (event) => {
      const btn = (event.target as Element | null)?.closest<HTMLButtonElement>('[data-choice-val]');
      if (!btn || select.disabled) return;
      const val = btn.dataset.choiceVal ?? '';
      if (select.value === val) return;
      select.value = val;
      syncChoiceGroup(group);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  // Backdrop click closes dialog
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close();
  });

  // Pressing Enter in Player Name triggers Save
  const nameInput = modal.querySelector<HTMLInputElement>('#settings-name-input');
  const saveNameBtn = modal.querySelector<HTMLButtonElement>('#settings-save-name');
  nameInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      saveNameBtn?.click();
    }
  });

  syncControls();

  return {
    setTab,
    getTab: () => activeTab,
    syncControls,
  };
}
