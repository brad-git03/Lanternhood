import { formatHeroName, formatJournalChapter } from './analytics';
import type { AdminPlayerFullSave, AdminPlayerRecord } from './types';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface InspectorRenderState {
  player: AdminPlayerRecord;
  loading: boolean;
  error: string | null;
  fullSave: AdminPlayerFullSave | null;
  canResetAccount?: boolean;
  resetBusy?: boolean;
  resetMessage?: { tone: 'ok' | 'error'; text: string } | null;
}

export function renderInspectorContent(state: InspectorRenderState): string {
  const { player, loading, error, fullSave, canResetAccount, resetBusy, resetMessage } = state;
  const displayName = player.playerName || player.username || 'Unnamed Player';
  const uidTag = player.playerUid ? `#${player.playerUid}` : 'No UID';

  const badges: string[] = [];
  badges.push(
    player.emailConfirmedAt
      ? '<span class="badge badge-success">Verified</span>'
      : '<span class="badge badge-warn">Unverified</span>',
  );
  if (player.isAdmin) {
    badges.push('<span class="badge badge-indigo">System Admin</span>');
  }
  badges.push(
    player.hasSave
      ? '<span class="badge badge-sky">Cloud Save</span>'
      : '<span class="badge badge-muted">No Save</span>',
  );

  const saveData = fullSave?.saveData ?? null;
  const troopProgress =
    saveData && typeof saveData.troopProgress === 'object' && saveData.troopProgress !== null
      ? (saveData.troopProgress as Record<string, Record<string, unknown>>)
      : null;
  const equipped =
    saveData && typeof saveData.equipped === 'object' && saveData.equipped !== null
      ? (saveData.equipped as Record<string, Record<string, string>>)
      : null;
  const visitedLocations =
    saveData && Array.isArray(saveData.visitedLocations)
      ? saveData.visitedLocations.filter((v): v is string => typeof v === 'string')
      : [];
  const earnedTitles =
    saveData && Array.isArray(saveData.earnedTitles)
      ? saveData.earnedTitles.filter((v): v is string => typeof v === 'string')
      : [];

  let partySection = '';
  if (player.activeParty.length > 0) {
    const cards = player.activeParty.map((heroId) => {
      const tp = troopProgress?.[heroId];
      const eq = equipped?.[heroId];
      const attrs =
        tp && typeof tp.attributes === 'object' && tp.attributes !== null
          ? (tp.attributes as Record<string, number>)
          : null;
      const lv = tp && typeof tp.level === 'number' ? tp.level : player.level;
      const attrLine = attrs
        ? `STR ${attrs.str ?? 0} · AGI ${attrs.agi ?? 0} · VIT ${attrs.vit ?? 0} · DEX ${attrs.dex ?? 0} · INT ${attrs.int ?? 0} · LUK ${attrs.luk ?? 0}`
        : 'Attributes loaded from full save';
      const eqEntries = eq ? Object.entries(eq).filter(([, v]) => Boolean(v)) : [];
      const eqLine =
        eqEntries.length > 0
          ? eqEntries.map(([slot, item]) => `<span class="chip">${escapeHtml(slot)}: ${escapeHtml(item)}</span>`).join('')
          : '<span class="muted">No equipped gear recorded</span>';

      return `
        <div class="inspector-hero-card">
          <div class="inspector-hero-head">
            <strong>${escapeHtml(formatHeroName(heroId))}</strong>
            <span class="mono muted">Lv. ${lv}</span>
          </div>
          <div class="inspector-hero-attrs mono">${escapeHtml(attrLine)}</div>
          <div class="inspector-chips">${eqLine}</div>
        </div>
      `;
    });
    partySection = `<div class="inspector-hero-grid">${cards.join('')}</div>`;
  } else {
    partySection = '<p class="muted">No active party recorded in cloud save.</p>';
  }

  let rawJsonSection = '';
  if (loading) {
    rawJsonSection = '<div class="inspector-loading">Loading full cloud save JSON...</div>';
  } else if (error) {
    rawJsonSection = `<div class="alert-error">${escapeHtml(error)}</div>`;
  } else if (!player.hasSave || !saveData) {
    rawJsonSection = '<p class="muted">This account has not uploaded a cloud save yet.</p>';
  } else {
    const prettyJson = JSON.stringify(saveData, null, 2);
    rawJsonSection = `
      <div class="json-toolbar">
        <span class="muted mono">Last synced: ${escapeHtml(formatDateTime(fullSave?.updatedAt ?? player.saveUpdatedAt))}</span>
        <div class="json-actions">
          <button type="button" class="btn btn-sm btn-secondary" data-action="copy-json">Copy JSON</button>
          <button type="button" class="btn btn-sm btn-secondary" data-action="download-json">Download JSON</button>
        </div>
      </div>
      <pre class="json-viewer" id="inspector-json-pre">${escapeHtml(prettyJson)}</pre>
    `;
  }

  return `
    <div class="drawer-header">
      <div>
        <div class="drawer-title-row">
          <h2>${escapeHtml(displayName)}</h2>
          <span class="mono muted">${escapeHtml(uidTag)}</span>
        </div>
        <div class="drawer-subtitle mono">@${escapeHtml(player.username || '—')} · ${escapeHtml(player.email)}</div>
        <div class="badge-row">${badges.join('')}</div>
      </div>
      <button type="button" class="icon-btn" data-action="close-drawer" aria-label="Close inspector">✕</button>
    </div>

    <div class="drawer-body">
      <section class="inspector-section">
        <h3>Progression Summary</h3>
        <div class="inspector-stats-grid">
          <div class="mini-stat"><span class="mini-label">Adventurer Rank</span><strong class="mono">Rank ${player.adventurerRank}</strong></div>
          <div class="mini-stat"><span class="mini-label">Party Level</span><strong class="mono">Lv. ${player.level}</strong></div>
          <div class="mini-stat"><span class="mini-label">Journal Chapter</span><strong>${escapeHtml(formatJournalChapter(player.journalChapter))}</strong></div>
          <div class="mini-stat"><span class="mini-label">Crypt Cleared</span><strong class="mono">${player.cryptHighestCleared} / 10</strong></div>
          <div class="mini-stat"><span class="mini-label">Guild War</span><strong class="mono">Tier ${player.guildWarRank} (${player.guildWarTrophies} 🏆)</strong></div>
          <div class="mini-stat"><span class="mini-label">Starter Hero</span><strong>${escapeHtml(formatHeroName(player.starterHeroId))}</strong></div>
        </div>
      </section>

      <section class="inspector-section">
        <h3>Economy &amp; Summons</h3>
        <div class="inspector-stats-grid">
          <div class="mini-stat"><span class="mini-label">Grave Marks</span><strong class="mono">${player.marks.toLocaleString()}</strong></div>
          <div class="mini-stat"><span class="mini-label">Cyan Crystals</span><strong class="mono">${player.materials.cyanCrystal.toLocaleString()}</strong></div>
          <div class="mini-stat"><span class="mini-label">Purple Crystals</span><strong class="mono">${player.materials.purpleCrystal.toLocaleString()}</strong></div>
          <div class="mini-stat"><span class="mini-label">Gacha Summons</span><strong class="mono">${player.gacha.summons.toLocaleString()}</strong></div>
          <div class="mini-stat"><span class="mini-label">Soul Shards</span><strong class="mono">${player.gacha.shards.toLocaleString()}</strong></div>
          <div class="mini-stat"><span class="mini-label">Claimed Runs</span><strong class="mono">${player.claimedRunsCount.toLocaleString()}</strong></div>
        </div>
      </section>

      <section class="inspector-section">
        <h3>Active Party &amp; Equipment</h3>
        ${partySection}
      </section>

      <section class="inspector-section">
        <h3>Account &amp; Metadata</h3>
        <div class="meta-list">
          <div><span class="muted">User ID</span><span class="mono">${escapeHtml(player.userId)}</span></div>
          <div><span class="muted">Registered</span><span class="mono">${escapeHtml(formatDateTime(player.createdAt))}</span></div>
          <div><span class="muted">Email Verified</span><span class="mono">${escapeHtml(formatDateTime(player.emailConfirmedAt))}</span></div>
          <div><span class="muted">Last Sign-In</span><span class="mono">${escapeHtml(formatDateTime(player.lastSignInAt))}</span></div>
          <div><span class="muted">Last Cloud Sync</span><span class="mono">${escapeHtml(formatDateTime(player.saveUpdatedAt))}</span></div>
          <div><span class="muted">Terms Version</span><span class="mono">${escapeHtml(player.termsVersion ?? '—')}</span></div>
          ${visitedLocations.length > 0 ? `<div><span class="muted">Visited Maps</span><span>${escapeHtml(visitedLocations.join(', '))}</span></div>` : ''}
          ${earnedTitles.length > 0 ? `<div><span class="muted">Earned Titles</span><span>${escapeHtml(earnedTitles.join(', '))}</span></div>` : ''}
        </div>
      </section>

      <section class="inspector-section">
        <h3>Raw Cloud Save JSON</h3>
        ${rawJsonSection}
      </section>

      ${
        canResetAccount
          ? `
      <section class="inspector-section inspector-danger-box">
        <h3>Danger Zone · Reset Account Progress</h3>
        <p class="muted">
          Clears this account's cloud save, mail inbox/claims, and gift code redemptions, and invalidates
          their local IndexedDB save on next login. Their login credentials and profile remain intact.
        </p>
        <div class="inspector-reset-row">
          <input
            type="text"
            class="input"
            id="inspector-reset-reason"
            maxlength="120"
            placeholder="Optional reason (e.g. QA retest)"
            ${resetBusy ? 'disabled' : ''}
          />
          <button
            type="button"
            class="btn btn-sm btn-danger"
            data-action="reset-account-progress"
            ${resetBusy ? 'disabled' : ''}
          >${resetBusy ? 'Resetting…' : 'Reset Progress'}</button>
        </div>
        ${
          resetMessage
            ? `<p class="${resetMessage.tone === 'error' ? 'alert-error' : 'inspector-reset-ok'}" role="status">${escapeHtml(resetMessage.text)}</p>`
            : ''
        }
      </section>
      `
          : ''
      }
    </div>
  `;
}
