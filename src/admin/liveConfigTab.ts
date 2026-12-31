import { DEFAULT_DEV_CONFIG, type DevConfig, type FeatureOverride } from '../sim/devConfig';
import { FEATURE_GATES, resolveFeatureVisibility, type FeatureGateDef } from '../sim/featureGates';
import type { AdminPlayerRecord } from './types';

export type FeatureFilterMode = 'all' | 'dock' | 'map' | 'overridden';

export const RATE_PRESETS = [0.5, 1, 2, 5, 10, 25] as const;

const NATURAL_CONFIG: DevConfig = {
  ...DEFAULT_DEV_CONFIG,
  featureGatingEnabled: true,
  cryptPublicAccess: true,
  featureOverrides: {},
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cloneDevConfig(cfg: DevConfig): DevConfig {
  return {
    expRate: cfg.expRate,
    dropRate: cfg.dropRate,
    marksRate: cfg.marksRate,
    featureGatingEnabled: cfg.featureGatingEnabled,
    unlockAllFieldStages: cfg.unlockAllFieldStages,
    bypassRankHeroGates: cfg.bypassRankHeroGates,
    miningSiteOpenToAll: cfg.miningSiteOpenToAll,
    cryptAdminPreview: cfg.cryptAdminPreview,
    cryptPublicAccess: cfg.cryptPublicAccess,
    exclusiveClassShopOpen: cfg.exclusiveClassShopOpen,
    featureOverrides: { ...cfg.featureOverrides },
  };
}

export function countConfigChanges(saved: DevConfig, draft: DevConfig): number {
  let diff = 0;
  if (saved.expRate !== draft.expRate) diff++;
  if (saved.dropRate !== draft.dropRate) diff++;
  if (saved.marksRate !== draft.marksRate) diff++;
  if (saved.featureGatingEnabled !== draft.featureGatingEnabled) diff++;
  if (saved.unlockAllFieldStages !== draft.unlockAllFieldStages) diff++;
  if (saved.bypassRankHeroGates !== draft.bypassRankHeroGates) diff++;
  if (saved.miningSiteOpenToAll !== draft.miningSiteOpenToAll) diff++;
  if (saved.cryptAdminPreview !== draft.cryptAdminPreview) diff++;
  if (saved.cryptPublicAccess !== draft.cryptPublicAccess) diff++;
  if (saved.exclusiveClassShopOpen !== draft.exclusiveClassShopOpen) diff++;
  const keys = new Set([...Object.keys(saved.featureOverrides), ...Object.keys(draft.featureOverrides)]);
  for (const k of keys) {
    if ((saved.featureOverrides[k] ?? 'auto') !== (draft.featureOverrides[k] ?? 'auto')) {
      diff++;
    }
  }
  return diff;
}

export interface FeatureReadiness {
  eligibleCount: number;
  totalWithSave: number;
  eligiblePct: number;
}

export function computeFeatureReadiness(
  feature: FeatureGateDef,
  players: AdminPlayerRecord[],
): FeatureReadiness {
  const savedPlayers = players.filter((p) => p.hasSave);
  const totalWithSave = savedPlayers.length;
  if (totalWithSave === 0) {
    return { eligibleCount: 0, totalWithSave: 0, eligiblePct: 0 };
  }
  let eligibleCount = 0;
  for (const p of savedPlayers) {
    const vis = resolveFeatureVisibility(
      feature.id,
      {
        adventurerRank: p.adventurerRank,
        journalChapter: p.journalChapter,
        cryptHighestCleared: p.cryptHighestCleared,
        claimedRankTasks: [],
      },
      NATURAL_CONFIG,
    );
    if (vis === 'unlocked') eligibleCount++;
  }
  return {
    eligibleCount,
    totalWithSave,
    eligiblePct: Math.round((eligibleCount / totalWithSave) * 100),
  };
}

function statusBadgeFor(override: FeatureOverride, gatingEnabled: boolean): string {
  if (!gatingEnabled) {
    return '<span class="badge badge-sky">Unlocked (Gating Off)</span>';
  }
  switch (override) {
    case 'unlocked':
      return '<span class="badge badge-sky">Force Unlocked</span>';
    case 'locked':
      return '<span class="badge badge-warn">Coming Soon</span>';
    case 'hidden':
      return '<span class="badge badge-rose">Hidden / In Dev</span>';
    default:
      return '<span class="badge badge-success">Live (Auto)</span>';
  }
}

export interface LiveConfigTabRenderArgs {
  savedConfig: DevConfig;
  draftConfig: DevConfig;
  updatedAt: string | null;
  updatedByEmail: string | null;
  players: AdminPlayerRecord[];
  featureQuery: string;
  featureFilter: FeatureFilterMode;
  saving: boolean;
  saveError: string | null;
  saveNotice: string | null;
  isDemoMode: boolean;
  formatRelative: (iso: string | null | undefined) => string;
}

export function renderLiveConfigTab(args: LiveConfigTabRenderArgs): string {
  const {
    savedConfig,
    draftConfig,
    updatedAt,
    updatedByEmail,
    players,
    featureQuery,
    featureFilter,
    saving,
    saveError,
    saveNotice,
    isDemoMode,
    formatRelative,
  } = args;

  const dirtyCount = countConfigChanges(savedConfig, draftConfig);
  const auditText = updatedAt
    ? `Last published ${formatRelative(updatedAt)}${updatedByEmail ? ` by ${updatedByEmail}` : ''}`
    : isDemoMode
      ? 'Demo mode · changes apply locally in this preview'
      : 'Default config active · not yet published to Supabase';

  // Rollout summary counts
  let liveAutoCount = 0;
  let forceUnlockedCount = 0;
  let comingSoonCount = 0;
  let hiddenCount = 0;

  for (const f of FEATURE_GATES) {
    const ov: FeatureOverride = draftConfig.featureOverrides[f.id] ?? 'auto';
    if (!draftConfig.featureGatingEnabled || ov === 'unlocked') forceUnlockedCount++;
    else if (ov === 'locked') comingSoonCount++;
    else if (ov === 'hidden') hiddenCount++;
    else liveAutoCount++;
  }

  const dockCount = FEATURE_GATES.filter((f) => f.category === 'dock').length;
  const mapCount = FEATURE_GATES.filter((f) => f.category === 'map').length;
  const overriddenCount = FEATURE_GATES.filter(
    (f) => (draftConfig.featureOverrides[f.id] ?? 'auto') !== 'auto',
  ).length;

  const q = featureQuery.trim().toLowerCase();
  const visibleFeatures = FEATURE_GATES.filter((f) => {
    const ov: FeatureOverride = draftConfig.featureOverrides[f.id] ?? 'auto';
    if (featureFilter === 'dock' && f.category !== 'dock') return false;
    if (featureFilter === 'map' && f.category !== 'map') return false;
    if (featureFilter === 'overridden' && ov === 'auto') return false;
    if (q) {
      const hay = `${f.label} ${f.id} ${f.unlockRequirement}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const rateCards: { key: 'expRate' | 'dropRate' | 'marksRate'; label: string; desc: string; value: number }[] = [
    { key: 'expRate', label: 'Global EXP Rate', desc: 'Combat & quest EXP multiplier for all players', value: draftConfig.expRate },
    { key: 'dropRate', label: 'Global Drop Rate', desc: 'Monster loot drop-chance multiplier', value: draftConfig.dropRate },
    { key: 'marksRate', label: 'Global Grave Marks Rate', desc: 'Dungeon, quest & reward Marks multiplier', value: draftConfig.marksRate },
  ];

  const featureRows =
    visibleFeatures.length > 0
      ? visibleFeatures
          .map((f) => {
            const ov: FeatureOverride = draftConfig.featureOverrides[f.id] ?? 'auto';
            const savedOv: FeatureOverride = savedConfig.featureOverrides[f.id] ?? 'auto';
            const rowDirty = ov !== savedOv;
            const readiness = computeFeatureReadiness(f, players);

            return `
          <tr class="${rowDirty ? 'row-dirty' : ''}">
            <td>
              <div class="player-cell">
                <strong>${escapeHtml(f.label)} ${rowDirty ? '<span class="dot-dirty" title="Unpublished change"></span>' : ''}</strong>
                <small class="mono">${escapeHtml(f.id)} · ${f.category === 'dock' ? 'HUD Button' : 'World Map'}</small>
              </div>
            </td>
            <td>
              <div class="player-cell">
                <strong class="mono">Ch. ${f.unlockRank}${f.requiresCryptLevel ? ` / Crypt L${f.requiresCryptLevel}` : ''}</strong>
                <small class="wrap-cell">${escapeHtml(f.unlockRequirement)}</small>
              </div>
            </td>
            <td>
              <div class="readiness-cell">
                <div class="readiness-bar"><span style="width:${readiness.eligiblePct}%"></span></div>
                <span class="mono muted">${readiness.eligibleCount}/${readiness.totalWithSave} (${readiness.eligiblePct}%)</span>
              </div>
            </td>
            <td>${statusBadgeFor(ov, draftConfig.featureGatingEnabled)}</td>
            <td>
              <select class="select select-sm" data-feature-override="${escapeHtml(f.id)}" aria-label="${escapeHtml(f.label)} rollout status" ${!draftConfig.featureGatingEnabled ? 'disabled' : ''}>
                <option value="auto" ${ov === 'auto' ? 'selected' : ''}>Auto (Normal Progression)</option>
                <option value="unlocked" ${ov === 'unlocked' ? 'selected' : ''}>Force Unlocked (All Players)</option>
                <option value="locked" ${ov === 'locked' ? 'selected' : ''}>Coming Soon (Locked Preview)</option>
                <option value="hidden" ${ov === 'hidden' ? 'selected' : ''}>Hidden (Not Yet Available)</option>
              </select>
            </td>
          </tr>
        `;
          })
          .join('')
      : '<tr><td colspan="5" class="empty-state">No features match the current filter.</td></tr>';

  return `
    <div class="page-header">
      <div>
        <h1>Live Config &amp; Feature Rollout</h1>
        <p>Control global gameplay rates and monitor or toggle features that are live, coming soon, or hidden from players.</p>
      </div>
      <div class="muted mono" style="font-size:12px;">${escapeHtml(auditText)}</div>
    </div>

    ${saveError ? `<div class="alert-error">${escapeHtml(saveError)}</div>` : ''}
    ${saveNotice ? `<div class="alert-success">${escapeHtml(saveNotice)}</div>` : ''}

    ${
      dirtyCount > 0
        ? `
      <div class="publish-bar" role="status">
        <div>
          <strong>${dirtyCount} unpublished ${dirtyCount === 1 ? 'change' : 'changes'}</strong>
          <span class="muted"> — Active game clients will pick up published updates on next load or tab focus.</span>
        </div>
        <div class="publish-actions">
          <button type="button" class="btn btn-sm btn-ghost" id="btn-discard-config" ${saving ? 'disabled' : ''}>Discard</button>
          <button type="button" class="btn btn-sm btn-primary" id="btn-publish-config" ${saving ? 'disabled' : ''}>
            ${saving ? 'Publishing...' : 'Publish Changes'}
          </button>
        </div>
      </div>
    `
        : ''
    }

    <div class="config-top-grid">
      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>Global Gameplay Rates</h2>
            <p>Live multipliers applied to all players (0.1× – 50×)</p>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" id="btn-reset-config">Reset to Defaults</button>
        </div>
        <div class="rate-list">
          ${rateCards
            .map(
              (r) => `
            <div class="rate-row">
              <div class="rate-meta">
                <label for="cfg-${r.key}"><strong>${r.label}</strong></label>
                <small class="muted">${r.desc}</small>
              </div>
              <div class="rate-controls">
                <input id="cfg-${r.key}" class="input rate-input mono" type="number" min="0.1" max="50" step="0.5" value="${r.value}" data-rate-input="${r.key}" />
                <div class="preset-group">
                  ${RATE_PRESETS.map(
                    (p) =>
                      `<button type="button" class="preset-btn mono ${r.value === p ? 'active' : ''}" data-rate-preset="${r.key}" data-rate-val="${p}">${p}×</button>`,
                  ).join('')}
                </div>
              </div>
            </div>
          `,
            )
            .join('')}
        </div>
      </section>

      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>Global Gate Switches</h2>
            <p>Master overrides for progression gating across all players</p>
          </div>
        </div>
        <div class="toggle-list">
          <label class="toggle-row">
            <div>
              <strong>Feature Gating Enabled</strong>
              <small class="muted">Turn off to immediately unlock every HUD button and World Map region for all players.</small>
            </div>
            <input type="checkbox" id="cfg-featureGatingEnabled" data-bool-key="featureGatingEnabled" ${draftConfig.featureGatingEnabled ? 'checked' : ''} />
          </label>
          <label class="toggle-row">
            <div>
              <strong>Unlock All Field Stages (01–05)</strong>
              <small class="muted">Let players enter Stages 01–05 on any unlocked wild map without clearing prior stages.</small>
            </div>
            <input type="checkbox" id="cfg-unlockAllFieldStages" data-bool-key="unlockAllFieldStages" ${draftConfig.unlockAllFieldStages ? 'checked' : ''} />
          </label>
          <label class="toggle-row">
            <div>
              <strong>Bypass Rank Slot &amp; Hero Gates</strong>
              <small class="muted">Unlock all 5 Active Party Slots and all Shop hero classes regardless of Adventurer Rank.</small>
            </div>
            <input type="checkbox" id="cfg-bypassRankHeroGates" data-bool-key="bypassRankHeroGates" ${draftConfig.bypassRankHeroGates ? 'checked' : ''} />
          </label>
          <label class="toggle-row" for="cfg-cryptAdminPreview">
            <div>
              <strong>Crypt Admin Preview</strong>
              <small class="muted">When enabled, verified admins can enter the Crypt.</small>
            </div>
            <input type="checkbox" id="cfg-cryptAdminPreview" data-bool-key="cryptAdminPreview" ${draftConfig.cryptAdminPreview ? 'checked' : ''} />
          </label>
          <label class="toggle-row" for="cfg-exclusiveClassShopOpen">
            <span><strong>Exclusive class listings</strong><small>Restore exclusive class purchases in the shop.</small></span>
            <input type="checkbox" id="cfg-exclusiveClassShopOpen" data-bool-key="exclusiveClassShopOpen" ${draftConfig.exclusiveClassShopOpen ? 'checked' : ''} />
          </label>
          <label class="toggle-row" for="cfg-cryptPublicAccess">
            <div>
              <strong>Crypt Public Access</strong>
              <small class="muted">Open Dungeons and The Crypt to players who have begun Chapter III.</small>
            </div>
            <input type="checkbox" id="cfg-cryptPublicAccess" data-bool-key="cryptPublicAccess" ${draftConfig.cryptPublicAccess ? 'checked' : ''} />
          </label>
          <label class="toggle-row" for="cfg-miningSiteOpenToAll">
            <div>
              <strong>Mining Site Open to Everyone</strong>
              <small class="muted">When ON, all players can access the standalone Raid Mining Site. When OFF, it is Admin-only.</small>
            </div>
            <input type="checkbox" id="cfg-miningSiteOpenToAll" data-bool-key="miningSiteOpenToAll" ${draftConfig.miningSiteOpenToAll ? 'checked' : ''} />
          </label>
        </div>
      </section>
    </div>

    <section class="feature-monitor-section">
      <div class="section-head-row">
        <div>
          <h2>Feature Rollout Monitor</h2>
          <p class="muted">Track which features are live, marked Coming Soon, or Hidden from players—alongside how many players currently meet each unlock requirement.</p>
        </div>
        <div class="metric-strip">
          <span class="metric-pill"><span>Live (Auto)</span><strong class="mono">${liveAutoCount}</strong></span>
          <span class="metric-pill"><span>Force Unlocked</span><strong class="mono">${forceUnlockedCount}</strong></span>
          <span class="metric-pill"><span>Coming Soon</span><strong class="mono">${comingSoonCount}</strong></span>
          <span class="metric-pill"><span>Hidden</span><strong class="mono">${hiddenCount}</strong></span>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-group">
          <input id="feature-search" class="input" type="search" placeholder="Search features or maps..." value="${escapeHtml(featureQuery)}" />
          <div class="segmented" role="group" aria-label="Filter features">
            <button type="button" data-feature-filter="all" class="${featureFilter === 'all' ? 'active' : ''}">All (${FEATURE_GATES.length})</button>
            <button type="button" data-feature-filter="dock" class="${featureFilter === 'dock' ? 'active' : ''}">HUD (${dockCount})</button>
            <button type="button" data-feature-filter="map" class="${featureFilter === 'map' ? 'active' : ''}">Maps (${mapCount})</button>
            <button type="button" data-feature-filter="overridden" class="${featureFilter === 'overridden' ? 'active' : ''}">Overridden (${overriddenCount})</button>
          </div>
        </div>
        <div class="muted mono" style="font-size:12px;">
          Showing ${visibleFeatures.length} of ${FEATURE_GATES.length} features
        </div>
      </div>

      <div class="table-card">
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Feature</th>
                <th>Default Unlock</th>
                <th>Player Readiness</th>
                <th>Effective Status</th>
                <th>Rollout Control</th>
              </tr>
            </thead>
            <tbody>${featureRows}</tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}
