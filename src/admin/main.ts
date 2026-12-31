import './admin.css';
import { mountAdminMail } from './mailTab';
import { mountGiftCodesTab } from './giftCodesTab';
import { mountMaintenanceTab } from './maintenanceTab';
import {
  checkIsCurrentUserAdmin,
  fetchAdminGameConfig,
  fetchAdminPlayers,
  fetchAdminPlayerSave,
  fetchAdminRole,
  getAdminSessionAccount,
  isSupabaseConfigured,
  publishAdminGameConfig,
  resetSingleAccountProgress,
  signInAdmin,
  signOutAdmin,
  type AuthAccount,
} from './adminService';
import {
  computeAdminAnalytics,
  formatHeroName,
  formatJournalChapter,
  getLastActiveMs,
  playersToAccountsCsv,
} from './analytics';
import { AdminChartsManager, type EconomyChartMode, type RankChartMode } from './charts';
import { renderInspectorContent } from './inspector';
import {
  cloneDevConfig,
  countConfigChanges,
  renderLiveConfigTab,
  type FeatureFilterMode,
} from './liveConfigTab';
import { DEFAULT_DEV_CONFIG, normalizeDevConfig, type DevConfig, type FeatureOverride } from '../sim/devConfig';
import type { AdminAnalytics, AdminPlayerFullSave, AdminPlayerRecord, AdminProgressResetRecord } from './types';

type GateState = 'loading' | 'unauthenticated' | 'forbidden' | 'ready';
type ActiveTab = 'overview' | 'players' | 'accounts' | 'config' | 'mail' | 'gift-codes' | 'maintenance';
type SortDir = 'asc' | 'desc';

type PlayerSortKey =
  | 'playerName'
  | 'adventurerRank'
  | 'level'
  | 'journalChapter'
  | 'cryptHighestCleared'
  | 'guildWarRank'
  | 'marks'
  | 'saveUpdatedAt';

type AccountSortKey =
  | 'username'
  | 'email'
  | 'verified'
  | 'createdAt'
  | 'lastSignInAt'
  | 'hasSave';

const IS_DEV = Boolean(import.meta.env?.DEV);

interface AppState {
  gate: GateState;
  isDemoMode: boolean;
  account: AuthAccount | null;
  adminRole: string | null;
  authError: string | null;
  authBusy: boolean;
  dataLoading: boolean;
  dataError: string | null;
  lastFetchedAt: string | null;
  players: AdminPlayerRecord[];
  demoSaves: Record<string, AdminPlayerFullSave>;
  demoResetHistory: AdminProgressResetRecord[];
  analytics: AdminAnalytics | null;
  activeTab: ActiveTab;
  rankChartMode: RankChartMode;
  economyChartMode: EconomyChartMode;
  // Players tab filters & sorting
  playerQuery: string;
  playerRankFilter: string;
  playerCryptFilter: string;
  playerSortKey: PlayerSortKey;
  playerSortDir: SortDir;
  // Accounts tab filters & sorting
  accountQuery: string;
  accountVerifyFilter: 'all' | 'verified' | 'unverified';
  accountSaveFilter: 'all' | 'with_save' | 'no_save';
  accountSortKey: AccountSortKey;
  accountSortDir: SortDir;
  // Inspector drawer
  inspectedPlayer: AdminPlayerRecord | null;
  inspectorLoading: boolean;
  inspectorError: string | null;
  inspectorSave: AdminPlayerFullSave | null;
  inspectorResetBusy: boolean;
  inspectorResetMessage: { tone: 'ok' | 'error'; text: string } | null;
  // Live Config & Features tab
  savedConfig: DevConfig;
  draftConfig: DevConfig;
  configUpdatedAt: string | null;
  configUpdatedByEmail: string | null;
  configSaving: boolean;
  configSaveError: string | null;
  configSaveNotice: string | null;
  featureQuery: string;
  featureFilter: FeatureFilterMode;
}

const state: AppState = {
  gate: 'loading',
  isDemoMode: false,
  account: null,
  adminRole: null,
  authError: null,
  authBusy: false,
  dataLoading: false,
  dataError: null,
  lastFetchedAt: null,
  players: [],
  demoSaves: {},
  demoResetHistory: [],
  analytics: null,
  activeTab: 'overview',
  rankChartMode: 'rank',
  economyChartMode: 'marks',
  playerQuery: '',
  playerRankFilter: 'all',
  playerCryptFilter: 'all',
  playerSortKey: 'adventurerRank',
  playerSortDir: 'desc',
  accountQuery: '',
  accountVerifyFilter: 'all',
  accountSaveFilter: 'all',
  accountSortKey: 'createdAt',
  accountSortDir: 'desc',
  inspectedPlayer: null,
  inspectorLoading: false,
  inspectorError: null,
  inspectorSave: null,
  inspectorResetBusy: false,
  inspectorResetMessage: null,
  savedConfig: cloneDevConfig(DEFAULT_DEV_CONFIG),
  draftConfig: cloneDevConfig(DEFAULT_DEV_CONFIG),
  configUpdatedAt: null,
  configUpdatedByEmail: null,
  configSaving: false,
  configSaveError: null,
  configSaveNotice: null,
  featureQuery: '',
  featureFilter: 'all',
};

const charts = new AdminChartsManager();
const appRoot = document.getElementById('admin-app') as HTMLDivElement;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
}

function formatRelative(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  return formatShortDate(iso);
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function enterDemoMode(): Promise<void> {
  if (!IS_DEV) return;
  const mod = await import('./demoData');
  const demo = mod.buildDemoDataset(Date.now());
  state.isDemoMode = true;
  state.adminRole = 'superadmin';
  state.demoResetHistory = [];
  state.gate = 'ready';
  state.dataError = null;
  state.players = demo.players;
  state.demoSaves = demo.savesByUserId;
  state.analytics = computeAdminAnalytics(demo.players);
  state.lastFetchedAt = new Date().toISOString();
  const demoCfg = normalizeDevConfig({
    ...DEFAULT_DEV_CONFIG,
    featureOverrides: {
      guildWar: 'locked',
      frostveiltown: 'hidden',
    },
  });
  state.savedConfig = cloneDevConfig(demoCfg);
  state.draftConfig = cloneDevConfig(demoCfg);
  state.configUpdatedAt = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
  state.configUpdatedByEmail = 'demo-admin@local';
  state.configSaveError = null;
  state.configSaveNotice = null;
  render();
}

async function loadLivePlayers(): Promise<void> {
  state.dataLoading = true;
  state.dataError = null;
  render();

  const [playersRes, configRes] = await Promise.all([fetchAdminPlayers(), fetchAdminGameConfig()]);
  state.dataLoading = false;

  if (!playersRes.ok) {
    state.dataError = playersRes.error;
    render();
    return;
  }

  state.players = playersRes.players;
  state.analytics = computeAdminAnalytics(playersRes.players);
  state.lastFetchedAt = new Date().toISOString();

  if (configRes.ok && configRes.record) {
    state.savedConfig = cloneDevConfig(configRes.record.config);
    state.draftConfig = cloneDevConfig(configRes.record.config);
    state.configUpdatedAt = configRes.record.updatedAt;
    state.configUpdatedByEmail = configRes.record.updatedByEmail;
    state.configSaveError = null;
  } else if (!configRes.ok) {
    state.configSaveError = configRes.error;
  }

  render();
}

async function verifySessionAndLoad(): Promise<void> {
  state.gate = 'loading';
  state.authError = null;
  state.isDemoMode = false;
  render();

  if (!isSupabaseConfigured()) {
    state.gate = 'unauthenticated';
    state.account = null;
    render();
    return;
  }

  const account = await getAdminSessionAccount();
  if (!account) {
    state.gate = 'unauthenticated';
    state.account = null;
    render();
    return;
  }

  state.account = account;
  const adminCheck = await checkIsCurrentUserAdmin();
  if (!adminCheck.ok) {
    state.gate = 'forbidden';
    state.authError = adminCheck.error;
    render();
    return;
  }

  if (!adminCheck.isAdmin) {
    state.gate = 'forbidden';
    state.authError = null;
    state.adminRole = null;
    render();
    return;
  }

  const roleRes = await fetchAdminRole();
  state.adminRole = roleRes.ok ? roleRes.role : null;

  state.gate = 'ready';
  await loadLivePlayers();
}

async function openInspector(userId: string): Promise<void> {
  const player = state.players.find((p) => p.userId === userId);
  if (!player) return;

  state.inspectedPlayer = player;
  state.inspectorError = null;
  state.inspectorSave = null;
  state.inspectorResetBusy = false;
  state.inspectorResetMessage = null;

  if (!player.hasSave) {
    state.inspectorLoading = false;
    renderDrawerOnly();
    return;
  }

  if (state.isDemoMode) {
    state.inspectorLoading = false;
    state.inspectorSave = state.demoSaves[userId] ?? null;
    renderDrawerOnly();
    return;
  }

  state.inspectorLoading = true;
  renderDrawerOnly();

  const res = await fetchAdminPlayerSave(userId);
  if (state.inspectedPlayer?.userId !== userId) return;

  state.inspectorLoading = false;
  if (!res.ok) {
    state.inspectorError = res.error;
  } else {
    state.inspectorSave = res.save;
  }
  renderDrawerOnly();
}

function closeInspector(): void {
  state.inspectedPlayer = null;
  state.inspectorLoading = false;
  state.inspectorError = null;
  state.inspectorSave = null;
  state.inspectorResetBusy = false;
  state.inspectorResetMessage = null;
  renderDrawerOnly();
}

function getFilteredPlayers(): AdminPlayerRecord[] {
  const q = state.playerQuery.trim().toLowerCase();
  const list = state.players.filter((p) => {
    if (!p.hasSave) return false;
    if (q) {
      const hay = `${p.playerName ?? ''} ${p.playerUid ?? ''} ${p.username} ${p.email}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (state.playerRankFilter !== 'all') {
      if (state.playerRankFilter === '1-3' && p.adventurerRank > 3) return false;
      if (state.playerRankFilter === '4-6' && (p.adventurerRank < 4 || p.adventurerRank > 6)) return false;
      if (state.playerRankFilter === '7-9' && p.adventurerRank < 7) return false;
    }
    if (state.playerCryptFilter !== 'all') {
      if (state.playerCryptFilter === '0' && p.cryptHighestCleared !== 0) return false;
      if (state.playerCryptFilter === '1-5' && (p.cryptHighestCleared < 1 || p.cryptHighestCleared > 5)) return false;
      if (state.playerCryptFilter === '6-9' && (p.cryptHighestCleared < 6 || p.cryptHighestCleared > 9)) return false;
      if (state.playerCryptFilter === '10' && p.cryptHighestCleared < 10) return false;
    }
    return true;
  });

  const dir = state.playerSortDir === 'asc' ? 1 : -1;
  list.sort((a, b) => {
    switch (state.playerSortKey) {
      case 'playerName':
        return dir * (a.playerName ?? a.username).localeCompare(b.playerName ?? b.username);
      case 'adventurerRank':
        return dir * (a.adventurerRank - b.adventurerRank || a.adventurerRankXp - b.adventurerRankXp);
      case 'level':
        return dir * (a.level - b.level || a.xp - b.xp);
      case 'journalChapter':
        return dir * (a.journalChapter - b.journalChapter);
      case 'cryptHighestCleared':
        return dir * (a.cryptHighestCleared - b.cryptHighestCleared);
      case 'guildWarRank':
        return dir * (a.guildWarRank - b.guildWarRank || a.guildWarTrophies - b.guildWarTrophies);
      case 'marks':
        return dir * (a.marks - b.marks);
      case 'saveUpdatedAt':
        return dir * ((getLastActiveMs(a) ?? 0) - (getLastActiveMs(b) ?? 0));
      default:
        return 0;
    }
  });

  return list;
}

function getFilteredAccounts(): AdminPlayerRecord[] {
  const q = state.accountQuery.trim().toLowerCase();
  const list = state.players.filter((p) => {
    if (q) {
      const hay = `${p.username} ${p.email} ${p.playerName ?? ''} ${p.playerUid ?? ''} ${p.userId}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (state.accountVerifyFilter === 'verified' && !p.emailConfirmedAt) return false;
    if (state.accountVerifyFilter === 'unverified' && p.emailConfirmedAt) return false;
    if (state.accountSaveFilter === 'with_save' && !p.hasSave) return false;
    if (state.accountSaveFilter === 'no_save' && p.hasSave) return false;
    return true;
  });

  const dir = state.accountSortDir === 'asc' ? 1 : -1;
  list.sort((a, b) => {
    switch (state.accountSortKey) {
      case 'username':
        return dir * a.username.localeCompare(b.username);
      case 'email':
        return dir * a.email.localeCompare(b.email);
      case 'verified':
        return dir * (Number(Boolean(a.emailConfirmedAt)) - Number(Boolean(b.emailConfirmedAt)));
      case 'createdAt':
        return dir * (Date.parse(a.createdAt) - Date.parse(b.createdAt));
      case 'lastSignInAt':
        return dir * ((Date.parse(a.lastSignInAt ?? '') || 0) - (Date.parse(b.lastSignInAt ?? '') || 0));
      case 'hasSave':
        return dir * (Number(a.hasSave) - Number(b.hasSave));
      default:
        return 0;
    }
  });

  return list;
}

function sortArrow(activeKey: string, key: string, dir: SortDir): string {
  if (activeKey !== key) return ' <span class="muted">↕</span>';
  return dir === 'asc' ? ' ▲' : ' ▼';
}

function renderGate(): string {
  if (state.gate === 'loading') {
    return `
      <div class="gate-shell">
        <div class="gate-card">
          <div class="gate-brand">
            <span class="brand-dot">LL</span>
            <strong>System Admin Control Panel</strong>
          </div>
          <p>Verifying administrator session...</p>
        </div>
      </div>
    `;
  }

  if (state.gate === 'forbidden') {
    const email = state.account?.email ?? 'your-email@example.com';
    return `
      <div class="gate-shell">
        <div class="gate-card">
          <div class="gate-brand">
            <span class="brand-dot">LL</span>
            <strong>System Admin Control Panel</strong>
          </div>
          <h1>Access Denied (403)</h1>
          <p>Signed in as <strong class="mono">${escapeHtml(email)}</strong>, which is not in the <code class="mono">public.admin_users</code> allowlist.</p>
          ${state.authError ? `<div class="alert-error">${escapeHtml(state.authError)}</div>` : ''}
          <div class="sql-hint">insert into public.admin_users (user_id, role)
select id, 'superadmin' from auth.users
where lower(email) = lower('${escapeHtml(email)}')
on conflict (user_id) do nothing;</div>
          <div class="gate-actions">
            <button type="button" class="btn btn-primary btn-block" id="btn-recheck-admin">Re-check Admin Access</button>
            <button type="button" class="btn btn-secondary btn-block" id="btn-gate-signout">Sign Out &amp; Switch Account</button>
            ${IS_DEV ? '<button type="button" class="btn btn-ghost btn-block" id="btn-demo-mode">Preview with Demo Data (Dev Only)</button>' : ''}
          </div>
        </div>
      </div>
    `;
  }

  const configured = isSupabaseConfigured();
  return `
    <div class="gate-shell">
      <div class="gate-card">
        <div class="gate-brand">
          <span class="brand-dot">LL</span>
          <strong>The Last Lantern · Admin</strong>
        </div>
        <h1>System Admin Sign In</h1>
        <p>Sign in with an authorized administrator account to inspect player progress, ranks, accounts, and analytics.</p>
        ${
          !configured
            ? '<div class="alert-info">Supabase environment variables (<code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>) are not configured on this build.</div>'
            : ''
        }
        ${state.authError ? `<div class="alert-error">${escapeHtml(state.authError)}</div>` : ''}
        <form id="admin-login-form">
          <div class="field">
            <label for="admin-identifier">Username or Email</label>
            <input id="admin-identifier" class="input" type="text" autocomplete="username" placeholder="admin@domain.com" required ${!configured ? 'disabled' : ''} />
          </div>
          <div class="field">
            <label for="admin-password">Password</label>
            <input id="admin-password" class="input" type="password" autocomplete="current-password" placeholder="••••••••" required ${!configured ? 'disabled' : ''} />
          </div>
          <div class="gate-actions">
            <button type="submit" class="btn btn-primary btn-block" ${state.authBusy || !configured ? 'disabled' : ''}>
              ${state.authBusy ? 'Signing in...' : 'Sign In to Admin Panel'}
            </button>
            ${IS_DEV ? '<button type="button" class="btn btn-secondary btn-block" id="btn-demo-mode">Preview with Demo Data (Dev Only)</button>' : ''}
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderOverviewTab(analytics: AdminAnalytics): string {
  const { kpis, economyTotals, cohorts } = analytics;
  const cohortRows =
    cohorts.length > 0
      ? cohorts
          .map(
            (c) => `
        <tr>
          <td>${escapeHtml(c.weekLabel)}</td>
          <td class="mono">${c.signups}</td>
          <td class="mono">${c.verified}</td>
          <td class="mono">${c.active7d}</td>
          <td class="mono">${c.avgChapter}</td>
          <td class="mono">${c.reachedCh3Plus}</td>
          <td class="mono">${c.cryptClearedAny}</td>
        </tr>
      `,
          )
          .join('')
      : '<tr><td colspan="7" class="muted" style="text-align:center;">No cohort data yet.</td></tr>';

  return `
    <div class="page-header">
      <div>
        <h1>Overview &amp; Chart Analysis</h1>
        <p>Live telemetry across registered accounts, player progression, party meta, economy, and retention cohorts.</p>
      </div>
      <div class="muted mono" style="font-size:12px;">
        Updated ${escapeHtml(formatRelative(state.lastFetchedAt))}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Registered Accounts</div>
        <div class="kpi-value mono">${kpis.totalAccounts.toLocaleString()}</div>
        <div class="kpi-sub">${kpis.verifiedAccounts.toLocaleString()} verified (${kpis.verifiedPct}%)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Active (24h / 7d)</div>
        <div class="kpi-value mono">${kpis.active24h.toLocaleString()} <span class="muted" style="font-size:15px;">/ ${kpis.active7d.toLocaleString()}</span></div>
        <div class="kpi-sub">${kpis.active30d.toLocaleString()} active in last 30d</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Cloud Saves</div>
        <div class="kpi-value mono">${kpis.cloudSavesCount.toLocaleString()}</div>
        <div class="kpi-sub">${kpis.onboardedCount.toLocaleString()} completed onboarding</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Avg Adventurer Rank</div>
        <div class="kpi-value mono">${kpis.avgAdventurerRank.toFixed(1)}</div>
        <div class="kpi-sub">Avg Party Level ${kpis.avgLevel.toFixed(1)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Crypt L10 Clears</div>
        <div class="kpi-value mono">${kpis.cryptL10Clears.toLocaleString()}</div>
        <div class="kpi-sub">Defeated Crypt Sovereign</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Summons</div>
        <div class="kpi-value mono">${kpis.totalGachaSummons.toLocaleString()}</div>
        <div class="kpi-sub">Avg ${economyTotals.avgSummons.toFixed(1)} per player</div>
      </div>
    </div>

    <div class="charts-grid">
      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>1. Account Growth &amp; Activity</h2>
            <p>Daily new signups vs. cumulative registered accounts (14-day window)</p>
          </div>
          <div class="metric-strip">
            <span class="metric-pill"><span>Verified</span><strong class="mono">${kpis.verifiedPct}%</strong></span>
            <span class="metric-pill"><span>7d Active</span><strong class="mono">${kpis.active7d}</strong></span>
          </div>
        </div>
        <div class="chart-wrap"><canvas id="chart-growth"></canvas></div>
      </section>

      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>2. Adventurer Rank &amp; Level Distribution</h2>
            <p>Player spread across Adventurer Ranks (1–9) and party level brackets</p>
          </div>
          <div class="segmented" role="group" aria-label="Distribution mode">
            <button type="button" data-rank-mode="rank" class="${state.rankChartMode === 'rank' ? 'active' : ''}">Ranks 1–9</button>
            <button type="button" data-rank-mode="level" class="${state.rankChartMode === 'level' ? 'active' : ''}">Levels</button>
          </div>
        </div>
        <div class="chart-wrap"><canvas id="chart-rank-level"></canvas></div>
      </section>

      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>3. Progression Funnel</h2>
            <p>Conversion from registration through onboarding, Journal chapters, and Crypt clears</p>
          </div>
        </div>
        <div class="chart-wrap tall"><canvas id="chart-funnel"></canvas></div>
      </section>

      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>4. Starter Hero &amp; Party Composition</h2>
            <p>Initial starter picks alongside most-fielded heroes in active parties</p>
          </div>
        </div>
        <div class="chart-split">
          <div>
            <div class="chart-sub-title">Starter Hero Picks</div>
            <div class="chart-wrap"><canvas id="chart-starters"></canvas></div>
          </div>
          <div>
            <div class="chart-sub-title">Active Party Usage</div>
            <div class="chart-wrap"><canvas id="chart-party"></canvas></div>
          </div>
        </div>
      </section>

      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>5. Economy &amp; Engagement</h2>
            <p>Grave Marks wealth brackets, Guild War tiers, and resource circulation</p>
          </div>
          <div class="segmented" role="group" aria-label="Economy mode">
            <button type="button" data-economy-mode="marks" class="${state.economyChartMode === 'marks' ? 'active' : ''}">Grave Marks</button>
            <button type="button" data-economy-mode="guild" class="${state.economyChartMode === 'guild' ? 'active' : ''}">Guild Tiers</button>
          </div>
        </div>
        <div class="metric-strip">
          <span class="metric-pill"><span>Total Marks</span><strong class="mono">${economyTotals.totalMarks.toLocaleString()}</strong></span>
          <span class="metric-pill"><span>Avg Marks</span><strong class="mono">${economyTotals.avgMarks.toLocaleString()}</strong></span>
          <span class="metric-pill"><span>Cyan Crystals</span><strong class="mono">${economyTotals.totalCyanCrystals.toLocaleString()}</strong></span>
          <span class="metric-pill"><span>Purple Crystals</span><strong class="mono">${economyTotals.totalPurpleCrystals.toLocaleString()}</strong></span>
        </div>
        <div class="chart-wrap"><canvas id="chart-economy"></canvas></div>
      </section>

      <section class="chart-card">
        <div class="chart-card-head">
          <div>
            <h2>6. Retention &amp; Drop-off Cohorts</h2>
            <p>Weekly signup cohorts compared by 7-day activity, Chapter 3+ reach, and Crypt clears</p>
          </div>
        </div>
        <div class="chart-wrap"><canvas id="chart-cohorts"></canvas></div>
        <div class="table-scroll">
          <table class="cohort-table">
            <thead>
              <tr>
                <th>Cohort</th>
                <th>Signups</th>
                <th>Verified</th>
                <th>Active 7d</th>
                <th>Avg Ch.</th>
                <th>Ch. 3+</th>
                <th>Crypt 1+</th>
              </tr>
            </thead>
            <tbody>${cohortRows}</tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

function renderPlayersTab(): string {
  const rows = getFilteredPlayers();
  const totalWithSave = state.players.filter((p) => p.hasSave).length;

  const tbody =
    rows.length > 0
      ? rows
          .map(
            (p, idx) => `
        <tr class="clickable" data-inspect-user="${escapeHtml(p.userId)}">
          <td class="mono muted">${idx + 1}</td>
          <td>
            <div class="player-cell">
              <strong>${escapeHtml(p.playerName || p.username || 'Unnamed')}</strong>
              <small class="mono">#${escapeHtml(p.playerUid || '------')} · @${escapeHtml(p.username || '—')}</small>
            </div>
          </td>
          <td><span class="badge badge-indigo mono">Rank ${p.adventurerRank}</span></td>
          <td class="mono">Lv. ${p.level}</td>
          <td>${escapeHtml(formatJournalChapter(p.journalChapter))}</td>
          <td class="mono">${p.cryptHighestCleared} / 10</td>
          <td class="mono">Tier ${p.guildWarRank} <span class="muted">(${p.guildWarTrophies})</span></td>
          <td class="mono">${p.marks.toLocaleString()}</td>
          <td>${escapeHtml(p.activeParty.map(formatHeroName).join(', ') || '—')}</td>
          <td class="mono muted">${escapeHtml(formatRelative(p.saveUpdatedAt))}</td>
        </tr>
      `,
          )
          .join('')
      : '<tr><td colspan="10" class="empty-state">No players match the current filters.</td></tr>';

  return `
    <div class="page-header">
      <div>
        <h1>Player Progress &amp; Ranks</h1>
        <p>Click any player row to inspect their full party, attributes, equipment, economy, and raw cloud save.</p>
      </div>
    </div>

    <div class="toolbar">
      <div class="toolbar-group">
        <input id="player-search" class="input" type="search" placeholder="Search name, #UID, @username, email..." value="${escapeHtml(state.playerQuery)}" />
        <select id="player-rank-filter" class="select" aria-label="Filter by Adventurer Rank">
          <option value="all" ${state.playerRankFilter === 'all' ? 'selected' : ''}>All Ranks</option>
          <option value="1-3" ${state.playerRankFilter === '1-3' ? 'selected' : ''}>Ranks 1–3</option>
          <option value="4-6" ${state.playerRankFilter === '4-6' ? 'selected' : ''}>Ranks 4–6</option>
          <option value="7-9" ${state.playerRankFilter === '7-9' ? 'selected' : ''}>Ranks 7–9</option>
        </select>
        <select id="player-crypt-filter" class="select" aria-label="Filter by Crypt Progress">
          <option value="all" ${state.playerCryptFilter === 'all' ? 'selected' : ''}>All Crypt Progress</option>
          <option value="0" ${state.playerCryptFilter === '0' ? 'selected' : ''}>Not Cleared (0)</option>
          <option value="1-5" ${state.playerCryptFilter === '1-5' ? 'selected' : ''}>Crypt L1–L5</option>
          <option value="6-9" ${state.playerCryptFilter === '6-9' ? 'selected' : ''}>Crypt L6–L9</option>
          <option value="10" ${state.playerCryptFilter === '10' ? 'selected' : ''}>Crypt L10 Cleared</option>
        </select>
      </div>
      <div class="muted mono" style="font-size:12px;">
        Showing ${rows.length} of ${totalWithSave} players with cloud saves
      </div>
    </div>

    <div class="table-card">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th class="sortable" data-player-sort="playerName">Player${sortArrow(state.playerSortKey, 'playerName', state.playerSortDir)}</th>
              <th class="sortable" data-player-sort="adventurerRank">Adv. Rank${sortArrow(state.playerSortKey, 'adventurerRank', state.playerSortDir)}</th>
              <th class="sortable" data-player-sort="level">Level${sortArrow(state.playerSortKey, 'level', state.playerSortDir)}</th>
              <th class="sortable" data-player-sort="journalChapter">Journal${sortArrow(state.playerSortKey, 'journalChapter', state.playerSortDir)}</th>
              <th class="sortable" data-player-sort="cryptHighestCleared">Crypt${sortArrow(state.playerSortKey, 'cryptHighestCleared', state.playerSortDir)}</th>
              <th class="sortable" data-player-sort="guildWarRank">Guild War${sortArrow(state.playerSortKey, 'guildWarRank', state.playerSortDir)}</th>
              <th class="sortable" data-player-sort="marks">Marks${sortArrow(state.playerSortKey, 'marks', state.playerSortDir)}</th>
              <th>Active Party</th>
              <th class="sortable" data-player-sort="saveUpdatedAt">Last Sync${sortArrow(state.playerSortKey, 'saveUpdatedAt', state.playerSortDir)}</th>
            </tr>
          </thead>
          <tbody>${tbody}</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Read-only leaderboard · click a row to open the Player Inspector</span>
        <span class="mono">${rows.length} rows</span>
      </div>
    </div>
  `;
}

function renderAccountsTab(): string {
  const rows = getFilteredAccounts();

  const tbody =
    rows.length > 0
      ? rows
          .map(
            (p) => `
        <tr class="clickable" data-inspect-user="${escapeHtml(p.userId)}">
          <td>
            <div class="player-cell">
              <strong>@${escapeHtml(p.username || '—')}${p.isAdmin ? ' <span class="badge badge-indigo">Admin</span>' : ''}</strong>
              <small class="mono">${escapeHtml(p.playerName ? `${p.playerName} (#${p.playerUid ?? '------'})` : 'No character yet')}</small>
            </div>
          </td>
          <td class="mono">${escapeHtml(p.email)}</td>
          <td>
            ${
              p.emailConfirmedAt
                ? '<span class="badge badge-success">Verified</span>'
                : '<span class="badge badge-warn">Unverified</span>'
            }
          </td>
          <td class="mono muted">${escapeHtml(formatShortDate(p.createdAt))}</td>
          <td class="mono muted">${escapeHtml(formatRelative(p.lastSignInAt))}</td>
          <td>
            ${
              p.hasSave
                ? `<span class="badge badge-sky">Synced · ${escapeHtml(formatRelative(p.saveUpdatedAt))}</span>`
                : '<span class="badge badge-muted">No Save</span>'
            }
          </td>
          <td class="mono muted">${escapeHtml(p.termsVersion ?? '—')}</td>
        </tr>
      `,
          )
          .join('')
      : '<tr><td colspan="7" class="empty-state">No registered accounts match the current filters.</td></tr>';

  return `
    <div class="page-header">
      <div>
        <h1>Registered Accounts</h1>
        <p>Complete directory of Supabase accounts, email verification states, sign-in timestamps, and cloud save sync status.</p>
      </div>
      <button type="button" class="btn btn-secondary" id="btn-export-csv">Export CSV (${rows.length})</button>
    </div>

    <div class="toolbar">
      <div class="toolbar-group">
        <input id="account-search" class="input" type="search" placeholder="Search username, email, UID, user ID..." value="${escapeHtml(state.accountQuery)}" />
        <select id="account-verify-filter" class="select" aria-label="Filter by verification status">
          <option value="all" ${state.accountVerifyFilter === 'all' ? 'selected' : ''}>All Verification States</option>
          <option value="verified" ${state.accountVerifyFilter === 'verified' ? 'selected' : ''}>Verified Only</option>
          <option value="unverified" ${state.accountVerifyFilter === 'unverified' ? 'selected' : ''}>Unverified Only</option>
        </select>
        <select id="account-save-filter" class="select" aria-label="Filter by cloud save status">
          <option value="all" ${state.accountSaveFilter === 'all' ? 'selected' : ''}>All Save States</option>
          <option value="with_save" ${state.accountSaveFilter === 'with_save' ? 'selected' : ''}>Has Cloud Save</option>
          <option value="no_save" ${state.accountSaveFilter === 'no_save' ? 'selected' : ''}>No Cloud Save</option>
        </select>
      </div>
      <div class="muted mono" style="font-size:12px;">
        Showing ${rows.length} of ${state.players.length} accounts
      </div>
    </div>

    <div class="table-card">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th class="sortable" data-account-sort="username">Username${sortArrow(state.accountSortKey, 'username', state.accountSortDir)}</th>
              <th class="sortable" data-account-sort="email">Email${sortArrow(state.accountSortKey, 'email', state.accountSortDir)}</th>
              <th class="sortable" data-account-sort="verified">Status${sortArrow(state.accountSortKey, 'verified', state.accountSortDir)}</th>
              <th class="sortable" data-account-sort="createdAt">Registered${sortArrow(state.accountSortKey, 'createdAt', state.accountSortDir)}</th>
              <th class="sortable" data-account-sort="lastSignInAt">Last Sign-In${sortArrow(state.accountSortKey, 'lastSignInAt', state.accountSortDir)}</th>
              <th class="sortable" data-account-sort="hasSave">Cloud Save${sortArrow(state.accountSortKey, 'hasSave', state.accountSortDir)}</th>
              <th>Terms</th>
            </tr>
          </thead>
          <tbody>${tbody}</tbody>
        </table>
      </div>
      <div class="table-footer">
        <span>Read-only account directory · click any row to inspect</span>
        <span class="mono">${rows.length} accounts</span>
      </div>
    </div>
  `;
}

function renderDashboard(): string {
  const envBadge = state.isDemoMode
    ? '<span class="env-pill env-demo">Demo Data</span>'
    : '<span class="env-pill env-live">Live Supabase</span>';

  const adminChipText = state.isDemoMode
    ? 'demo-admin@local'
    : state.account?.email || state.account?.username || 'Admin';

  let tabBody = '';
  if (state.activeTab === 'mail') {
    tabBody = '<section id="admin-mail-tab" aria-label="Mail administration"></section>';
  } else if (state.activeTab === 'gift-codes') {
    tabBody = '<section id="admin-gift-codes-tab" aria-label="Gift code administration"></section>';
  } else if (state.activeTab === 'maintenance') {
    tabBody = '<section id="admin-maintenance-tab" aria-label="Maintenance and progress reset"></section>';
  } else if (state.dataLoading && !state.analytics) {
    tabBody = '<div class="empty-state">Loading player and account data from Supabase...</div>';
  } else if (state.dataError && !state.analytics) {
    tabBody = `<div class="alert-error">${escapeHtml(state.dataError)}</div>`;
  } else if (state.activeTab === 'overview' && state.analytics) {
    tabBody = renderOverviewTab(state.analytics);
  } else if (state.activeTab === 'players') {
    tabBody = renderPlayersTab();
  } else if (state.activeTab === 'accounts') {
    tabBody = renderAccountsTab();
  } else if (state.activeTab === 'config') {
    tabBody = renderLiveConfigTab({
      savedConfig: state.savedConfig,
      draftConfig: state.draftConfig,
      updatedAt: state.configUpdatedAt,
      updatedByEmail: state.configUpdatedByEmail,
      players: state.players,
      featureQuery: state.featureQuery,
      featureFilter: state.featureFilter,
      saving: state.configSaving,
      saveError: state.configSaveError,
      saveNotice: state.configSaveNotice,
      isDemoMode: state.isDemoMode,
      formatRelative,
    });
  }

  const dirtyConfigCount = countConfigChanges(state.savedConfig, state.draftConfig);

  return `
    <div class="admin-shell">
      <header class="topbar">
        <div class="topbar-left">
          <div class="topbar-title">
            <span class="brand-dot">LL</span>
            <span>Admin Control Panel</span>
            ${envBadge}
          </div>
          <nav class="nav-tabs" aria-label="Admin sections">
            <button type="button" class="nav-tab ${state.activeTab === 'overview' ? 'active' : ''}" data-tab="overview">Overview &amp; Charts</button>
            <button type="button" class="nav-tab ${state.activeTab === 'players' ? 'active' : ''}" data-tab="players">Player Progress &amp; Ranks</button>
            <button type="button" class="nav-tab ${state.activeTab === 'accounts' ? 'active' : ''}" data-tab="accounts">Registered Accounts</button>
            <button type="button" class="nav-tab ${state.activeTab === 'config' ? 'active' : ''}" data-tab="config">Live Config &amp; Features${dirtyConfigCount > 0 ? ` <span class="tab-dot">${dirtyConfigCount}</span>` : ''}</button>
            <button type="button" class="nav-tab ${state.activeTab === 'mail' ? 'active' : ''}" data-tab="mail">Mail</button>
            <button type="button" class="nav-tab ${state.activeTab === 'gift-codes' ? 'active' : ''}" data-tab="gift-codes">Gift Codes</button>
            <button type="button" class="nav-tab ${state.activeTab === 'maintenance' ? 'active' : ''}" data-tab="maintenance">Maintenance</button>
          </nav>
        </div>

        <div class="topbar-right">
          ${
            state.isDemoMode
              ? '<button type="button" class="btn btn-sm btn-secondary" id="btn-exit-demo">Exit Demo</button>'
              : `<button type="button" class="btn btn-sm btn-secondary" id="btn-refresh" ${state.dataLoading ? 'disabled' : ''}>${state.dataLoading ? 'Refreshing...' : 'Refresh'}</button>`
          }
          <span class="admin-user-chip mono" title="${escapeHtml(adminChipText)}">${escapeHtml(adminChipText)}</span>
          ${
            !state.isDemoMode
              ? '<button type="button" class="btn btn-sm btn-ghost" id="btn-signout">Sign Out</button>'
              : ''
          }
        </div>
      </header>

      <main class="main-content">
        ${state.dataError && state.analytics ? `<div class="alert-error">${escapeHtml(state.dataError)}</div>` : ''}
        ${tabBody}
      </main>
    </div>

    <div class="drawer-backdrop ${state.inspectedPlayer ? '' : 'hidden'}" id="inspector-backdrop">
      <aside class="drawer-panel" id="inspector-panel" role="dialog" aria-label="Player Inspector"></aside>
    </div>
  `;
}

function renderDrawerOnly(): void {
  const backdrop = document.getElementById('inspector-backdrop');
  const panel = document.getElementById('inspector-panel');
  if (!backdrop || !panel) return;

  if (!state.inspectedPlayer) {
    backdrop.classList.add('hidden');
    panel.innerHTML = '';
    return;
  }

  backdrop.classList.remove('hidden');
  panel.innerHTML = renderInspectorContent({
    player: state.inspectedPlayer,
    loading: state.inspectorLoading,
    error: state.inspectorError,
    fullSave: state.inspectorSave,
    canResetAccount: state.adminRole === 'superadmin' || state.isDemoMode,
    resetBusy: state.inspectorResetBusy,
    resetMessage: state.inspectorResetMessage,
  });

  panel.querySelector('[data-action="close-drawer"]')?.addEventListener('click', closeInspector);

  panel.querySelector('[data-action="reset-account-progress"]')?.addEventListener('click', async () => {
    const target = state.inspectedPlayer;
    if (!target || state.inspectorResetBusy) return;
    const labelName = target.username ? `@${target.username}` : target.email || target.userId;
    const confirmed = window.confirm(
      `Reset all game progress for ${labelName}?\n\nThis clears their cloud save, mail state, and gift code redemptions, and forces their local save to reset on next login. Their login account will remain intact.`,
    );
    if (!confirmed) return;

    const reasonEl = panel.querySelector<HTMLInputElement>('#inspector-reset-reason');
    const reason = reasonEl?.value.trim() ?? '';

    state.inspectorResetBusy = true;
    state.inspectorResetMessage = null;
    renderDrawerOnly();

    if (state.isDemoMode) {
      delete state.demoSaves[target.userId];
      state.players = state.players.map((p) =>
        p.userId === target.userId
          ? {
              ...p,
              hasSave: false,
              saveUpdatedAt: null,
              onboarded: false,
              level: 1,
              xp: 0,
              marks: 0,
              adventurerRank: 1,
              adventurerRankXp: 0,
              journalChapter: 1,
              cryptHighestCleared: 0,
              guildWarRank: 1,
              guildWarTrophies: 0,
              claimedRunsCount: 0,
              activeParty: [],
              materials: { cyanCrystal: 0, purpleCrystal: 0 },
              gacha: { summons: 0, shards: 0, pity: 0, skinPity: 0 },
            }
          : p,
      );
      state.analytics = computeAdminAnalytics(state.players);
      state.demoResetHistory = [
        {
          id: `demo-reset-${Date.now()}`,
          scope: 'account',
          wipeEpoch: state.demoResetHistory[0]?.wipeEpoch ?? 0,
          label: reason,
          targetUserId: target.userId,
          targetUsername: target.username || null,
          targetEmail: target.email || null,
          triggeredByEmail: 'demo-admin@local',
          deletedAccounts: 0,
          deletedSaves: target.hasSave ? 1 : 0,
          deletedMail: 0,
          deletedGiftCodes: 0,
          createdAt: new Date().toISOString(),
        },
        ...state.demoResetHistory,
      ];
      state.inspectedPlayer = state.players.find((p) => p.userId === target.userId) ?? null;
      state.inspectorSave = null;
      state.inspectorResetBusy = false;
      state.inspectorResetMessage = { tone: 'ok', text: `Progress reset for ${labelName} (Demo Mode).` };
      render();
      return;
    }

    const res = await resetSingleAccountProgress(target.userId, reason);
    state.inspectorResetBusy = false;
    if (!res.ok) {
      state.inspectorResetMessage = { tone: 'error', text: res.error };
      renderDrawerOnly();
      return;
    }

    state.inspectorSave = null;
    state.inspectorResetMessage = { tone: 'ok', text: `Progress reset for ${labelName}.` };
    await loadLivePlayers();
    state.inspectedPlayer = state.players.find((p) => p.userId === target.userId) ?? null;
    renderDrawerOnly();
  });

  panel.querySelector('[data-action="copy-json"]')?.addEventListener('click', async (e) => {
    if (!state.inspectorSave) return;
    const btn = e.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(JSON.stringify(state.inspectorSave.saveData, null, 2));
      btn.textContent = 'Copied!';
      setTimeout(() => {
        btn.textContent = 'Copy JSON';
      }, 1500);
    } catch {
      btn.textContent = 'Copy Failed';
    }
  });

  panel.querySelector('[data-action="download-json"]')?.addEventListener('click', () => {
    if (!state.inspectorSave || !state.inspectedPlayer) return;
    const slug = (state.inspectedPlayer.username || state.inspectedPlayer.userId).replace(/[^a-z0-9_-]/gi, '_');
    downloadTextFile(
      `save-${slug}.json`,
      JSON.stringify(state.inspectorSave.saveData, null, 2),
      'application/json;charset=utf-8',
    );
  });
}

function bindEvents(): void {
  if (state.gate !== 'ready') {
    const form = document.getElementById('admin-login-form') as HTMLFormElement | null;
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const idEl = document.getElementById('admin-identifier') as HTMLInputElement | null;
      const pwEl = document.getElementById('admin-password') as HTMLInputElement | null;
      if (!idEl || !pwEl) return;

      state.authBusy = true;
      state.authError = null;
      render();

      const res = await signInAdmin(idEl.value, pwEl.value);
      state.authBusy = false;
      if (!res.ok) {
        state.authError = res.error;
        render();
        return;
      }
      await verifySessionAndLoad();
    });

    document.getElementById('btn-recheck-admin')?.addEventListener('click', () => {
      void verifySessionAndLoad();
    });

    document.getElementById('btn-gate-signout')?.addEventListener('click', async () => {
      await signOutAdmin();
      state.account = null;
      state.gate = 'unauthenticated';
      state.authError = null;
      render();
    });

    document.getElementById('btn-demo-mode')?.addEventListener('click', () => {
      void enterDemoMode();
    });
    return;
  }

  // Topbar navigation
  appRoot.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.tab as ActiveTab;
      if (next && next !== state.activeTab) {
        state.activeTab = next;
        window.scrollTo({ top: 0, behavior: 'instant' });
        render();
      }
    });
  });

  document.getElementById('btn-refresh')?.addEventListener('click', () => {
    void loadLivePlayers();
  });

  document.getElementById('btn-exit-demo')?.addEventListener('click', () => {
    state.isDemoMode = false;
    state.players = [];
    state.analytics = null;
    void verifySessionAndLoad();
  });

  document.getElementById('btn-signout')?.addEventListener('click', async () => {
    charts.destroyAll();
    await signOutAdmin();
    state.account = null;
    state.players = [];
    state.analytics = null;
    state.gate = 'unauthenticated';
    render();
  });

  // Chart toggles
  appRoot.querySelectorAll<HTMLButtonElement>('[data-rank-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.rankMode as RankChartMode;
      if (mode && mode !== state.rankChartMode) {
        state.rankChartMode = mode;
        render();
      }
    });
  });

  appRoot.querySelectorAll<HTMLButtonElement>('[data-economy-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.economyMode as EconomyChartMode;
      if (mode && mode !== state.economyChartMode) {
        state.economyChartMode = mode;
        render();
      }
    });
  });

  // Players tab filters & sort
  const playerSearch = document.getElementById('player-search') as HTMLInputElement | null;
  playerSearch?.addEventListener('input', () => {
    state.playerQuery = playerSearch.value;
    const pos = playerSearch.selectionStart ?? state.playerQuery.length;
    render();
    const nextEl = document.getElementById('player-search') as HTMLInputElement | null;
    nextEl?.focus();
    nextEl?.setSelectionRange(pos, pos);
  });

  const rankFilter = document.getElementById('player-rank-filter') as HTMLSelectElement | null;
  rankFilter?.addEventListener('change', () => {
    state.playerRankFilter = rankFilter.value;
    render();
  });

  const cryptFilter = document.getElementById('player-crypt-filter') as HTMLSelectElement | null;
  cryptFilter?.addEventListener('change', () => {
    state.playerCryptFilter = cryptFilter.value;
    render();
  });

  appRoot.querySelectorAll<HTMLElement>('[data-player-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.playerSort as PlayerSortKey;
      if (state.playerSortKey === key) {
        state.playerSortDir = state.playerSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.playerSortKey = key;
        state.playerSortDir = key === 'playerName' ? 'asc' : 'desc';
      }
      render();
    });
  });

  // Accounts tab filters, sort & CSV export
  const accountSearch = document.getElementById('account-search') as HTMLInputElement | null;
  accountSearch?.addEventListener('input', () => {
    state.accountQuery = accountSearch.value;
    const pos = accountSearch.selectionStart ?? state.accountQuery.length;
    render();
    const nextEl = document.getElementById('account-search') as HTMLInputElement | null;
    nextEl?.focus();
    nextEl?.setSelectionRange(pos, pos);
  });

  const verifyFilter = document.getElementById('account-verify-filter') as HTMLSelectElement | null;
  verifyFilter?.addEventListener('change', () => {
    state.accountVerifyFilter = verifyFilter.value as AppState['accountVerifyFilter'];
    render();
  });

  const saveFilter = document.getElementById('account-save-filter') as HTMLSelectElement | null;
  saveFilter?.addEventListener('change', () => {
    state.accountSaveFilter = saveFilter.value as AppState['accountSaveFilter'];
    render();
  });

  appRoot.querySelectorAll<HTMLElement>('[data-account-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.accountSort as AccountSortKey;
      if (state.accountSortKey === key) {
        state.accountSortDir = state.accountSortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.accountSortKey = key;
        state.accountSortDir = key === 'username' || key === 'email' ? 'asc' : 'desc';
      }
      render();
    });
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    const filtered = getFilteredAccounts();
    const csv = playersToAccountsCsv(filtered);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`lantern-accounts-${dateStamp}.csv`, csv, 'text/csv;charset=utf-8');
  });

  // Row inspect clicks
  appRoot.querySelectorAll<HTMLElement>('[data-inspect-user]').forEach((row) => {
    row.addEventListener('click', () => {
      const uid = row.dataset.inspectUser;
      if (uid) void openInspector(uid);
    });
  });

  // Live Config & Features tab handlers
  appRoot.querySelectorAll<HTMLInputElement>('[data-rate-input]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.rateInput as 'expRate' | 'dropRate' | 'marksRate';
      const next = normalizeDevConfig({ ...state.draftConfig, [key]: Number(input.value) });
      state.draftConfig = next;
      state.configSaveNotice = null;
      render();
    });
  });

  appRoot.querySelectorAll<HTMLButtonElement>('[data-rate-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.ratePreset as 'expRate' | 'dropRate' | 'marksRate';
      const val = Number(btn.dataset.rateVal);
      state.draftConfig = normalizeDevConfig({ ...state.draftConfig, [key]: val });
      state.configSaveNotice = null;
      render();
    });
  });

  appRoot.querySelectorAll<HTMLInputElement>('[data-bool-key]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.boolKey as 'featureGatingEnabled' | 'unlockAllFieldStages' | 'bypassRankHeroGates' | 'miningSiteOpenToAll' | 'cryptAdminPreview' | 'cryptPublicAccess' | 'exclusiveClassShopOpen';
      state.draftConfig = normalizeDevConfig({ ...state.draftConfig, [key]: cb.checked });
      state.configSaveNotice = null;
      render();
    });
  });

  appRoot.querySelectorAll<HTMLSelectElement>('[data-feature-override]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const featureId = sel.dataset.featureOverride;
      if (!featureId) return;
      const val = sel.value as FeatureOverride;
      const nextOverrides = { ...state.draftConfig.featureOverrides };
      if (val === 'auto') delete nextOverrides[featureId];
      else nextOverrides[featureId] = val;
      state.draftConfig = normalizeDevConfig({ ...state.draftConfig, featureOverrides: nextOverrides });
      state.configSaveNotice = null;
      render();
    });
  });

  const featureSearch = document.getElementById('feature-search') as HTMLInputElement | null;
  featureSearch?.addEventListener('input', () => {
    state.featureQuery = featureSearch.value;
    const pos = featureSearch.selectionStart ?? state.featureQuery.length;
    render();
    const nextEl = document.getElementById('feature-search') as HTMLInputElement | null;
    nextEl?.focus();
    nextEl?.setSelectionRange(pos, pos);
  });

  appRoot.querySelectorAll<HTMLButtonElement>('[data-feature-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.featureFilter as FeatureFilterMode;
      if (mode && mode !== state.featureFilter) {
        state.featureFilter = mode;
        render();
      }
    });
  });

  document.getElementById('btn-reset-config')?.addEventListener('click', () => {
    state.draftConfig = cloneDevConfig(DEFAULT_DEV_CONFIG);
    state.configSaveNotice = null;
    render();
  });

  document.getElementById('btn-discard-config')?.addEventListener('click', () => {
    state.draftConfig = cloneDevConfig(state.savedConfig);
    state.configSaveError = null;
    state.configSaveNotice = null;
    render();
  });

  document.getElementById('btn-publish-config')?.addEventListener('click', async () => {
    state.configSaveError = null;
    state.configSaveNotice = null;

    if (state.isDemoMode) {
      state.savedConfig = cloneDevConfig(state.draftConfig);
      state.configUpdatedAt = new Date().toISOString();
      state.configUpdatedByEmail = 'demo-admin@local';
      state.configSaveNotice = 'Changes published in Demo Data mode.';
      render();
      return;
    }

    state.configSaving = true;
    render();

    const res = await publishAdminGameConfig(state.draftConfig);
    state.configSaving = false;

    if (!res.ok) {
      state.configSaveError = res.error;
      render();
      return;
    }

    state.savedConfig = cloneDevConfig(res.record.config);
    state.draftConfig = cloneDevConfig(res.record.config);
    state.configUpdatedAt = res.record.updatedAt;
    state.configUpdatedByEmail = res.record.updatedByEmail;
    state.configSaveNotice = 'Global config published! Active game clients will pick it up automatically.';
    render();
  });

  // Drawer backdrop close
  document.getElementById('inspector-backdrop')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeInspector();
  });

  if (state.inspectedPlayer) {
    renderDrawerOnly();
  }
}

function render(): void {
  charts.destroyAll();
  appRoot.innerHTML = state.gate === 'ready' ? renderDashboard() : renderGate();
  bindEvents();

  const mailTab = appRoot.querySelector<HTMLElement>('#admin-mail-tab');
  if (mailTab) mountAdminMail(mailTab, state.players, state.isDemoMode);
  const giftCodesTab = appRoot.querySelector<HTMLElement>('#admin-gift-codes-tab');
  if (giftCodesTab) mountGiftCodesTab(giftCodesTab, state.isDemoMode);
  const maintenanceTab = appRoot.querySelector<HTMLElement>('#admin-maintenance-tab');
  if (maintenanceTab) {
    mountMaintenanceTab(maintenanceTab, {
      players: state.players,
      isSuperadmin: state.adminRole === 'superadmin',
      isDemoMode: state.isDemoMode,
      demoHistory: state.demoResetHistory,
      onGlobalWipeCompleted: async (record) => {
        closeInspector();
        if (state.isDemoMode) {
          state.players = state.players
            .filter((p) => p.isAdmin)
            .map((p) => ({
              ...p,
              hasSave: false,
              saveUpdatedAt: null,
              onboarded: false,
              level: 1,
              xp: 0,
              marks: 0,
              adventurerRank: 1,
              adventurerRankXp: 0,
              journalChapter: 1,
              cryptHighestCleared: 0,
              guildWarRank: 1,
              guildWarTrophies: 0,
              claimedRunsCount: 0,
              activeParty: [],
              materials: { cyanCrystal: 0, purpleCrystal: 0 },
              gacha: { summons: 0, shards: 0, pity: 0, skinPity: 0 },
            }));
          state.demoSaves = {};
          state.demoResetHistory = [record, ...state.demoResetHistory];
          state.analytics = computeAdminAnalytics(state.players);
          render();
        } else {
          await loadLivePlayers();
        }
      },
    });
  }

  if (state.gate === 'ready' && state.activeTab === 'overview' && state.analytics) {
    charts.renderAll(state.analytics, {
      rankMode: state.rankChartMode,
      economyMode: state.economyChartMode,
    });
  }
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.inspectedPlayer) {
    closeInspector();
  }
});

void verifySessionAndLoad();
