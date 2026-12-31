// Developer Control Panel: live gameplay rate multipliers (EXP, Drop, Marks),
// Adventurer Rank switcher, tutorial reset/skip, and per-feature gate overrides.

import type { ProgressionStore } from '../game/save';
import {
  getDevConfig,
  onDevConfigChange,
  resetDevConfig,
  setFeatureOverride,
  updateDevConfig,
  type FeatureOverride,
} from '../sim/devConfig';
import { getRankTier, MAX_ADVENTURER_RANK } from '../sim/adventurerRank';
import { FEATURE_GATES } from '../sim/featureGates';
import {
  addPartyCombatXp,
  markContextualSpotlightSeen,
  resetTutorialForReplay,
  setAdventurerRank,
  setTutorialCompleted,
} from '../sim/progression';
import { activateMiningSite } from '../sim/workers';
import { unlockAllCharacters } from '../sim/shop';
import {
  isAdminMode,
  isDevToolsEnabled,
  isLocalDevAdminMode,
  onAdminAccessChange,
  onAdminModeChange,
  setAdminMode,
} from './admin';

export interface DevControlPanelHandle {
  open: () => void;
  close: () => void;
}

const RATE_PRESETS = [0.5, 1, 2, 5, 10, 25] as const;

export function mountDevControlPanel(
  appRoot: HTMLElement,
  store: ProgressionStore,
  onRefreshAll: () => void,
  onReplayTutorial?: () => void,
): DevControlPanelHandle {
  const dialog = document.createElement('dialog');
  dialog.id = 'dev-control-panel';
  dialog.className = 'dungeon-dialog dev-control-dialog';
  dialog.setAttribute('aria-labelledby', 'dev-panel-title');
  dialog.innerHTML = `
    <div class="scroll-sheet dev-panel-sheet">
      <header class="dev-panel-header">
        <div>
          <span class="dev-eyebrow">DEVELOPER CONTROL PANEL</span>
          <h2 id="dev-panel-title">Gameplay &amp; Onboarding Config</h2>
        </div>
        <button type="button" id="dev-panel-close" class="rj-close-btn" aria-label="Close developer panel">×</button>
      </header>

      <nav class="dev-panel-tabs" role="tablist">
        <button type="button" role="tab" class="dev-tab is-active" data-dev-tab="rates" aria-selected="true">Global Rates</button>
        <button type="button" role="tab" class="dev-tab" data-dev-tab="progression" aria-selected="false">Rank &amp; Tutorial</button>
        <button type="button" role="tab" class="dev-tab" data-dev-tab="gates" aria-selected="false">Feature Gates</button>
      </nav>

      <section class="dev-tab-pane" data-dev-pane="rates">
        <div class="dev-rate-card">
          <div class="dev-rate-head">
            <label for="dev-exp-rate">Global EXP Rate</label>
            <strong id="dev-exp-rate-val">1×</strong>
          </div>
          <div class="dev-rate-controls">
            <input id="dev-exp-rate" type="number" min="0.1" max="50" step="0.5" value="1">
            <div class="dev-preset-row" data-rate-key="expRate">
              ${RATE_PRESETS.map((v) => `<button type="button" class="dev-preset-btn" data-val="${v}">${v}×</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="dev-rate-card">
          <div class="dev-rate-head">
            <label for="dev-drop-rate">Global Drop Rate</label>
            <strong id="dev-drop-rate-val">1×</strong>
          </div>
          <div class="dev-rate-controls">
            <input id="dev-drop-rate" type="number" min="0.1" max="50" step="0.5" value="1">
            <div class="dev-preset-row" data-rate-key="dropRate">
              ${RATE_PRESETS.map((v) => `<button type="button" class="dev-preset-btn" data-val="${v}">${v}×</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="dev-rate-card">
          <div class="dev-rate-head">
            <label for="dev-marks-rate">Global Grave Marks Rate</label>
            <strong id="dev-marks-rate-val">1×</strong>
          </div>
          <div class="dev-rate-controls">
            <input id="dev-marks-rate" type="number" min="0.1" max="50" step="0.5" value="1">
            <div class="dev-preset-row" data-rate-key="marksRate">
              ${RATE_PRESETS.map((v) => `<button type="button" class="dev-preset-btn" data-val="${v}">${v}×</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="dev-footer-actions">
          <button type="button" id="dev-reset-all" class="dev-btn-ghost">Reset All Dev Config</button>
        </div>
      </section>

      <section class="dev-tab-pane" data-dev-pane="progression" hidden>
        <div class="dev-toggle-list">
          <label class="dev-toggle-row">
            <span>
              <strong>Admin Mode</strong>
              <small>Unlock admin-only controls in Troops (Unlock All) and Equipment (custom stat editing).</small>
            </span>
            <input id="dev-admin-mode" type="checkbox">
          </label>
          <label class="dev-toggle-row">
            <span>
              <strong>Feature Gating Enabled</strong>
              <small>Turn off to immediately unlock all HUD buttons &amp; World Map regions.</small>
            </span>
            <input id="dev-gating-enabled" type="checkbox" checked>
          </label>
          <label class="dev-toggle-row">
            <span>
              <strong>Unlock All Field Stages (01–05)</strong>
              <small>Allow selecting Stages 01–05 on any unlocked wild map without clearing prior stages.</small>
            </span>
            <input id="dev-unlock-stages" type="checkbox">
          </label>
          <label class="dev-toggle-row">
            <span>
              <strong>Bypass Rank Slot &amp; Hero Gates</strong>
              <small>Unlock all 5 Active Party Slots and all 20 Shop hero classes regardless of Adventurer Rank.</small>
            </span>
            <input id="dev-bypass-rank-hero" type="checkbox">
          </label>
          <label class="dev-toggle-row">
            <span>
              <strong>Mining Site Open to Everyone</strong>
              <small>When ON, all players can access the standalone Mining Site feature. When OFF, it is Admin-only.</small>
            </span>
            <input id="dev-mining-site-open" type="checkbox">
          </label>
        </div>

        <div class="dev-block">
          <span class="dev-block-label">Set Adventurer Rank (Current: <strong id="dev-current-rank">1</strong>)</span>
          <div class="dev-rank-grid" id="dev-rank-grid">
            ${[1, 3, 5, 10, 15, 20, 25, MAX_ADVENTURER_RANK].map((r) => `<button type="button" class="dev-rank-btn" data-set-rank="${r}" title="${getRankTier(r).name}">Rank ${r}</button>`).join('')}
          </div>
        </div>

        <div class="dev-block">
          <span class="dev-block-label">Tutorial &amp; Quick Grants</span>
          <div class="dev-action-row">
            <button type="button" id="dev-replay-tutorial" class="dev-btn">Replay Spotlight Tutorial</button>
            <button type="button" id="dev-skip-tutorial" class="dev-btn-ghost">Skip Tutorial</button>
            <button type="button" id="dev-grant-gold" class="dev-btn-ghost">+1,000 Gold</button>
            <button type="button" id="dev-grant-marks" class="dev-btn-ghost">+100 Grave Marks</button>
            <button type="button" id="dev-grant-xp" class="dev-btn-ghost">+200 Party XP</button>
            <button type="button" id="dev-activate-mining-site" class="dev-btn-ghost">Activate Mining Site (2h)</button>
            <button type="button" id="dev-unlock-all-chars" class="dev-btn-ghost" hidden>Unlock All Characters</button>
          </div>
        </div>
      </section>

      <section class="dev-tab-pane" data-dev-pane="gates" hidden>
        <p class="dev-gates-note">Override any HUD button or World Map region individually to test custom onboarding orders.</p>
        <div class="dev-gates-list" id="dev-gates-list"></div>
      </section>

      <p class="dev-status" id="dev-status" aria-live="polite"></p>
    </div>
  `;
  appRoot.append(dialog);

  const tabs = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-dev-tab]'));
  const panes = Array.from(dialog.querySelectorAll<HTMLElement>('[data-dev-pane]'));
  const expInput = dialog.querySelector<HTMLInputElement>('#dev-exp-rate')!;
  const dropInput = dialog.querySelector<HTMLInputElement>('#dev-drop-rate')!;
  const marksInput = dialog.querySelector<HTMLInputElement>('#dev-marks-rate')!;
  const expVal = dialog.querySelector<HTMLElement>('#dev-exp-rate-val')!;
  const dropVal = dialog.querySelector<HTMLElement>('#dev-drop-rate-val')!;
  const marksVal = dialog.querySelector<HTMLElement>('#dev-marks-rate-val')!;
  const adminToggle = dialog.querySelector<HTMLInputElement>('#dev-admin-mode')!;
  const gatingToggle = dialog.querySelector<HTMLInputElement>('#dev-gating-enabled')!;
  const stagesToggle = dialog.querySelector<HTMLInputElement>('#dev-unlock-stages')!;
  const bypassRankHeroToggle = dialog.querySelector<HTMLInputElement>('#dev-bypass-rank-hero')!;
  const miningSiteOpenToggle = dialog.querySelector<HTMLInputElement>('#dev-mining-site-open')!;
  const currentRankEl = dialog.querySelector<HTMLElement>('#dev-current-rank')!;
  const gatesList = dialog.querySelector<HTMLElement>('#dev-gates-list')!;
  const statusEl = dialog.querySelector<HTMLElement>('#dev-status')!;
  const unlockAllCharsBtn = dialog.querySelector<HTMLButtonElement>('#dev-unlock-all-chars')!;

  function setStatus(msg: string): void {
    statusEl.textContent = msg;
  }

  function render(): void {
    const cfg = getDevConfig();
    expInput.value = String(cfg.expRate);
    dropInput.value = String(cfg.dropRate);
    marksInput.value = String(cfg.marksRate);
    expVal.textContent = `${cfg.expRate}×`;
    dropVal.textContent = `${cfg.dropRate}×`;
    marksVal.textContent = `${cfg.marksRate}×`;
    adminToggle.checked = isAdminMode();
    unlockAllCharsBtn.hidden = !isLocalDevAdminMode();
    gatingToggle.checked = cfg.featureGatingEnabled;
    stagesToggle.checked = cfg.unlockAllFieldStages;
    bypassRankHeroToggle.checked = cfg.bypassRankHeroGates;
    miningSiteOpenToggle.checked = cfg.miningSiteOpenToAll;
    currentRankEl.textContent = `${store.state.adventurerRank} · ${getRankTier(store.state.adventurerRank).name} (${store.state.adventurerRankXp} EXP · Ch.${store.state.journalChapter})`;

    for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-set-rank]')) {
      btn.classList.toggle('is-active', Number(btn.dataset.setRank) === store.state.adventurerRank);
    }

    gatesList.innerHTML = FEATURE_GATES.map((g) => {
      const ov: FeatureOverride = cfg.featureOverrides[g.id] ?? 'auto';
      return `
        <div class="dev-gate-row">
          <div class="dev-gate-info">
            <strong>${g.label}</strong>
            <small>${g.category === 'dock' ? 'HUD Button' : 'World Map'} · Default Rank ${g.unlockRank}</small>
          </div>
          <select class="dev-gate-select" data-feature-id="${g.id}" aria-label="${g.label} visibility">
            <option value="auto" ${ov === 'auto' ? 'selected' : ''}>Auto (Rank ${g.unlockRank})</option>
            <option value="unlocked" ${ov === 'unlocked' ? 'selected' : ''}>Unlocked</option>
            <option value="locked" ${ov === 'locked' ? 'selected' : ''}>Locked Preview</option>
            <option value="hidden" ${ov === 'hidden' ? 'selected' : ''}>Hidden</option>
          </select>
        </div>
      `;
    }).join('');
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      const target = tab.dataset.devTab;
      for (const t of tabs) {
        const active = t.dataset.devTab === target;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      }
      for (const pane of panes) {
        pane.hidden = pane.dataset.devPane !== target;
      }
    });
  }

  expInput.addEventListener('change', () => {
    const cfg = updateDevConfig({ expRate: Number(expInput.value) });
    setStatus(`Global EXP Rate set to ${cfg.expRate}×.`);
  });
  dropInput.addEventListener('change', () => {
    const cfg = updateDevConfig({ dropRate: Number(dropInput.value) });
    setStatus(`Global Drop Rate set to ${cfg.dropRate}×.`);
  });
  marksInput.addEventListener('change', () => {
    const cfg = updateDevConfig({ marksRate: Number(marksInput.value) });
    setStatus(`Global Grave Marks Rate set to ${cfg.marksRate}×.`);
  });

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
      return;
    }
    if (!(event.target instanceof Element)) return;
    const presetBtn = event.target.closest<HTMLButtonElement>('.dev-preset-btn');
    if (presetBtn) {
      const row = presetBtn.closest<HTMLElement>('[data-rate-key]');
      const key = row?.dataset.rateKey as 'expRate' | 'dropRate' | 'marksRate' | undefined;
      if (key) {
        const val = Number(presetBtn.dataset.val);
        updateDevConfig({ [key]: val });
        setStatus(`${key} set to ${val}×.`);
      }
      return;
    }
    const rankBtn = event.target.closest<HTMLButtonElement>('[data-set-rank]');
    if (rankBtn) {
      const r = Number(rankBtn.dataset.setRank);
      void store.commit((p) => setAdventurerRank(p, r)).then(() => {
        setStatus(`Adventurer Rank set to Rank ${r}.`);
        render();
        onRefreshAll();
      });
    }
  });

  adminToggle.addEventListener('change', () => {
    setAdminMode(adminToggle.checked);
    setStatus(adminToggle.checked ? 'Admin Mode enabled.' : 'Admin Mode disabled.');
    onRefreshAll();
  });

  gatingToggle.addEventListener('change', () => {
    updateDevConfig({ featureGatingEnabled: gatingToggle.checked });
    setStatus(gatingToggle.checked ? 'Feature Gating enabled.' : 'Feature Gating disabled — all features unlocked.');
    onRefreshAll();
  });

  stagesToggle.addEventListener('change', () => {
    updateDevConfig({ unlockAllFieldStages: stagesToggle.checked });
    setStatus(stagesToggle.checked ? 'All Field Stages 01–05 unlocked.' : 'Field Stages follow normal progression.');
    onRefreshAll();
  });

  bypassRankHeroToggle.addEventListener('change', () => {
    updateDevConfig({ bypassRankHeroGates: bypassRankHeroToggle.checked });
    setStatus(bypassRankHeroToggle.checked ? 'Rank Slot & Hero Gates bypassed (all 5 slots & 20 heroes unlocked).' : 'Rank Slot & Hero Gates follow Adventurer Rank.');
    onRefreshAll();
  });

  miningSiteOpenToggle.addEventListener('change', () => {
    updateDevConfig({ miningSiteOpenToAll: miningSiteOpenToggle.checked });
    setStatus(miningSiteOpenToggle.checked ? 'Mining Site is now OPEN to everyone.' : 'Mining Site is now Admin-only.');
    onRefreshAll();
  });

  dialog.querySelector<HTMLButtonElement>('#dev-activate-mining-site')!.addEventListener('click', () => {
    const now = Date.now();
    void store.commit((p) => {
      const res = activateMiningSite(p, now, { forceReplace: true });
      return res.ok ? { ok: true, state: res.state } : { ok: false, reason: res.reason };
    }).then(() => {
      setStatus('Activated a 2h Raid Mining Site (timer starts when the first Miner is deployed).');
      render();
      onRefreshAll();
    });
  });

  unlockAllCharsBtn.addEventListener('click', () => {
    if (!isLocalDevAdminMode()) return;
    unlockAllCharsBtn.disabled = true;
    void store.commit((p) => (
      isLocalDevAdminMode()
        ? unlockAllCharacters(p)
        : { ok: false, reason: 'Enable Admin Mode on localhost to unlock all characters.' }
    )).then((res) => {
      if (res.ok) {
        setStatus(`Unlocked ${res.unlockedIds.length} characters (${res.troopCount} total in roster).`);
      } else {
        setStatus(res.reason);
      }
      render();
      onRefreshAll();
    }).finally(() => {
      unlockAllCharsBtn.disabled = false;
    });
  });

  gatesList.addEventListener('change', (event) => {
    const sel = event.target as HTMLSelectElement;
    if (!sel.matches('.dev-gate-select') || !sel.dataset.featureId) return;
    setFeatureOverride(sel.dataset.featureId, sel.value as FeatureOverride);
    setStatus(`Updated ${sel.dataset.featureId} -> ${sel.value}.`);
    onRefreshAll();
  });

  dialog.querySelector<HTMLButtonElement>('#dev-reset-all')!.addEventListener('click', () => {
    resetDevConfig();
    setStatus('Developer config reset to defaults (1× rates, auto gating).');
    onRefreshAll();
  });

  dialog.querySelector<HTMLButtonElement>('#dev-replay-tutorial')!.addEventListener('click', () => {
    void store.commit((p) => resetTutorialForReplay(p, true)).then(() => {
      dialog.close();
      onReplayTutorial?.();
      onRefreshAll();
    });
  });

  dialog.querySelector<HTMLButtonElement>('#dev-skip-tutorial')!.addEventListener('click', () => {
    void store.commit((p) => {
      const t = setTutorialCompleted(p, true);
      const next = t.ok ? t.state : p;
      const s = markContextualSpotlightSeen(next, 'skip-all');
      return s.ok ? s : { ok: true, state: next };
    }).then(() => {
      setStatus('Spotlight tutorial marked completed.');
      onRefreshAll();
    });
  });

  dialog.querySelector<HTMLButtonElement>('#dev-grant-gold')!.addEventListener('click', () => {
    void store.commit((p) => ({ ok: true, state: { ...p, gold: p.gold + 1000 } })).then(() => {
      setStatus('Granted +1,000 Gold.');
    });
  });

  dialog.querySelector<HTMLButtonElement>('#dev-grant-marks')!.addEventListener('click', () => {
    void store.commit((p) => ({ ok: true, state: { ...p, marks: p.marks + 100 } })).then(() => {
      setStatus('Granted +100 Grave Marks.');
      onRefreshAll();
    });
  });

  dialog.querySelector<HTMLButtonElement>('#dev-grant-xp')!.addEventListener('click', () => {
    void store.commit((p) => ({ ok: true, state: addPartyCombatXp(p, p.activeParty, 200).state })).then(() => {
      setStatus('Granted +200 XP to active party.');
      onRefreshAll();
    });
  });

  dialog.querySelector<HTMLButtonElement>('#dev-panel-close')!.addEventListener('click', () => dialog.close());

  onAdminAccessChange((isAdmin) => {
    if (!isAdmin && dialog.open) dialog.close();
  });
  onAdminModeChange(() => {
    if (dialog.open) render();
  });
  onDevConfigChange(() => {
    if (dialog.open) render();
  });
  store.onChange(() => {
    if (dialog.open) render();
  });

  return {
    open() {
      if (!isDevToolsEnabled()) return;
      render();
      if (!dialog.open) dialog.showModal();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}
