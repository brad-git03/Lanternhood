// The Lantern Rite modal: banner carousel, summon buttons, the altar scene, results, rates and pity.
// Banners and the class pool are edited in src/sim/gacha.config.ts.

import { GRAVE_MARK_URL } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import { animateAltarFigure, drawAltarPortrait, SummonRite, type RiteResult } from '../game/summonRite';
import {
  DROP_NAME, GACHA_BANNERS, GACHA_CLASS_BY_ID, GACHA_RULES, GACHA_SKIN_BY_ID, GACHA_TIER_ORDER, GACHA_TIERS, gachaClassName,
  pityCount, pityRemaining, poolOfTier, rewardName, SKIN_BANNER_REWARDS, summonClasses, tierLabel, tierRate,
  type GachaBanner, type GachaTierId, type SummonResult,
} from '../sim/gacha';
import { getEquipmentDef } from '../sim/equipment';
import { resolveGearIcon } from './blacksmithModal';
import { seedFromString } from '../sim/rng';
import { currentTroopCount, troopLimit } from '../sim/shop';
import './summon.css';

const backgrounds = import.meta.glob<string>(['../../assets/ui/loading/maps/*.webp', '../../assets/ui/gacha/*'], { eager: true, query: '?url', import: 'default' });
const beacons = import.meta.glob<string>('../../assets/ui/loot-beacons/loot-beacon-*.png', { eager: true, query: '?url', import: 'default' });
const backgroundUrl = (b: GachaBanner) =>
  backgrounds[`../../assets/${b.background.replace(/\.png$/, '.webp')}`]
  ?? backgrounds[`../../assets/${b.background}`]
  ?? '';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The tier a banner's featured figure belongs to. */
const featuredTier = (b: GachaBanner): GachaTierId => (b.kind === 'skin' ? 'mythic' : GACHA_CLASS_BY_ID[b.featured].tier);
const featuredName = (b: GachaBanner) => rewardName(b.kind, b.featured);
const toRite = (r: SummonResult): RiteResult => ({
  kind: r.kind, id: r.id, tier: r.tier, iconUrl: r.kind === 'item' ? resolveGearIcon(r.id) : undefined,
});
const beaconUrl = (tier: string) => beacons[`../../assets/ui/loot-beacons/loot-beacon-${tier}.png`] ?? '';

const REASONS: Record<string, string> = {
  'insufficient-marks': 'Not enough Grave Marks.',
  'unknown-banner': 'That banner has ended.',
};

const coin = (size: number) => `<img src="${GRAVE_MARK_URL}" width="${size}" height="${size}" alt="">`;

/** Feet line and canvas size for the banner's featured class (big kits fit, small kits stand on the same line). */
const HERO_CANVAS = { w: 120, h: 84, ground: 80 };

export interface SummonHandle {
  open(): void;
  rite: SummonRite;
}

export function mountSummon(
  store: ProgressionStore,
  isPartyLocked: () => boolean = () => false,
): SummonHandle {
  const dialog = document.createElement('dialog');
  dialog.id = 'summon-modal';
  dialog.className = 'dungeon-dialog summon-dialog';
  dialog.setAttribute('aria-labelledby', 'summon-title');
  dialog.innerHTML = `
    <div class="scroll-sheet summon-sheet">
      <header class="summon-head">
        <div class="summon-heading">
          <h2 id="summon-title">The Lantern Rite</h2>
          <p>Offer Grave Marks at the crypt altar and a soul answers the lantern.</p>
        </div>
        <div class="summon-wallet">
          <span class="summon-pill" title="Grave Marks">${coin(20)}<strong data-marks>0</strong><span class="sr-only"> Grave Marks</span></span>
          <span class="summon-pill shards" title="Soul Shards, from summoning a class you already recruited"><i aria-hidden="true"></i><strong data-shards>0</strong><span class="sr-only"> Soul Shards</span></span>
        </div>
        <button type="button" class="summon-close" data-close aria-label="Close the Lantern Rite">×</button>
      </header>

      <div class="summon-frame">
        <section class="summon-banner" data-banner aria-roledescription="carousel" aria-label="Summon banners">
          <div class="summon-banner-art" data-banner-art></div>
          <div class="summon-banner-shade"></div>
          <div class="summon-banner-hero" aria-hidden="true">
            <span class="summon-banner-beacon" data-banner-beacon></span>
            <canvas width="${HERO_CANVAS.w}" height="${HERO_CANVAS.h}" data-banner-hero></canvas>
          </div>
          <div class="summon-banner-copy" aria-live="polite">
            <span class="summon-chip" data-banner-chip></span>
            <h3 data-banner-title></h3>
            <p data-banner-sub></p>
            <p class="summon-banner-featured"><strong data-banner-name></strong> · <span data-banner-rate></span></p>
          </div>
          <button type="button" class="summon-nav prev" data-nav="-1" aria-label="Previous banner">‹</button>
          <button type="button" class="summon-nav next" data-nav="1" aria-label="Next banner">›</button>
          <div class="summon-dots" role="tablist" aria-label="Choose a banner" data-dots></div>
        </section>

        <section class="summon-stage" data-stage hidden>
          <canvas data-rite aria-label="The summoning altar" role="img"></canvas>
          <div class="summon-nameplate" data-nameplate aria-live="polite">
            <span class="tier" data-np-tier></span>
            <span class="cls" data-np-name></span>
          </div>
          <p class="summon-quote" data-quote></p>
          <button type="button" class="summon-skip" data-skip hidden>Skip ▸</button>
          <button type="button" class="summon-back" data-back hidden>‹ Banners</button>
        </section>
      </div>
      <p class="summon-quote summon-quote-below" data-quote-below></p>

      <div class="summon-actions">
        <button type="button" class="summon-btn" data-pull="1">
          <strong>Summon</strong>
          <span class="cost">${coin(16)}<span data-cost-1></span><span class="sr-only"> Grave Marks</span></span>
        </button>
        <button type="button" class="summon-btn" data-pull="${GACHA_RULES.multiCount}">
          <strong>Summon ×${GACHA_RULES.multiCount}</strong>
          <span class="cost">${coin(16)}<span data-cost-10></span><span class="sr-only"> Grave Marks</span></span>
          <span class="tag" data-multi-tag></span>
        </button>
      </div>
      <p class="summon-error" data-error role="alert" hidden></p>

      <section class="summon-card summon-results" data-results hidden>
        <h3><span data-results-title>Souls answered</span> <small>· tap one to see it at the altar</small></h3>
        <ol data-result-list></ol>
      </section>

      <div class="summon-info">
        <section class="summon-card">
          <h3 data-rates-title>Soul rates</h3>
          <ul class="summon-rates" data-rates></ul>
        </section>
        <section class="summon-card">
          <h3>Lantern oil</h3>
          <div class="summon-pity">
            <div class="summon-oil" data-oil><span></span></div>
            <p><span data-pity></span><br><small data-pity-note></small></p>
          </div>
          <p class="summon-roster" data-roster></p>
        </section>
      </div>
      <label class="summon-calm"><input type="checkbox" data-calm> Reduce flashing</label>
    </div>`;
  document.getElementById('app')!.append(dialog);

  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => dialog.querySelector<T>(sel)!;
  const opener = document.querySelector<HTMLButtonElement>('#floating-summon-btn');
  const bannerEl = $('[data-banner]');
  const stageEl = $('[data-stage]');
  const heroCanvas = $<HTMLCanvasElement>('[data-banner-hero]');
  const calm = $<HTMLInputElement>('[data-calm]');
  calm.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let bannerIndex = 0;
  let stopHero: () => void = () => {};
  let pending = false;
  let lastResults: SummonResult[] = [];
  let lastKind: GachaBanner['kind'] = 'class';

  const rite = new SummonRite($<HTMLCanvasElement>('[data-rite]'), {
    calm: () => calm.checked,
    onFinish: (best) => {
      $('[data-skip]').hidden = true;
      $('[data-back]').hidden = false;
      showCard(lastResults[best]);
      if (lastResults.length > 1) showResults(best);
      sync();
    },
  });
  let riteLoaded: Promise<void> | null = null;

  const banner = () => GACHA_BANNERS[bannerIndex];

  // ---- banner carousel
  const dots = $('[data-dots]');
  dots.innerHTML = GACHA_BANNERS.map((b, i) =>
    `<button type="button" role="tab" data-dot="${i}" aria-label="${b.title}"></button>`).join('');
  $('.summon-nav.prev').hidden = $('.summon-nav.next').hidden = dots.hidden = GACHA_BANNERS.length < 2;

  function renderBanner(): void {
    const b = banner();
    const tierId = featuredTier(b);
    const tier = GACHA_TIERS[tierId];
    const label = tierLabel(b.kind, tierId);
    bannerEl.style.setProperty('--tier', tier.ui);
    bannerEl.style.setProperty('--tier-ink', tier.ink);
    bannerEl.dataset.kind = b.kind;
    $('[data-banner-art]').style.backgroundImage = `url('${backgroundUrl(b)}')`;
    $('[data-banner-art]').style.backgroundPosition = b.focus;
    $('[data-banner-beacon]').style.backgroundImage = `url('${beaconUrl(tierId)}')`;
    $('[data-banner-chip]').textContent = `Featured · ${label}`;
    $('[data-banner-title]').textContent = b.title;
    $('[data-banner-sub]').textContent = b.subtitle;
    $('[data-banner-name]').textContent = featuredName(b);
    $('[data-banner-rate]').textContent = b.kind === 'skin'
      ? `${tierRate('skin', 'mythic')}% · ${rewardName('item', b.rareWeapon)} ${tierRate('skin', 'rare')}%`
      : `${Math.round(b.rateUp * 100)}% of ${label} summons`;
    $('[data-multi-tag]').textContent = `One ${tierLabel(b.kind, GACHA_RULES.multiFloor)} or better`;
    $('[data-rates-title]').textContent = b.kind === 'skin' ? 'Offering rates' : 'Soul rates';
    $('[data-pity-note]').textContent = `A ${tierLabel(b.kind, 'rare')} or better is guaranteed when the lantern is full.`
      + (b.kind === 'skin' ? ' Skin banners share their own lantern.' : '');
    $('[data-cost-1]').textContent = String(b.cost.single);
    $('[data-cost-10]').textContent = String(b.cost.multi);
    for (const d of dots.querySelectorAll<HTMLButtonElement>('[data-dot]')) {
      d.setAttribute('aria-selected', String(Number(d.dataset.dot) === bannerIndex));
    }
    stopHero();
    stopHero = dialog.open ? animateAltarFigure(heroCanvas, { kind: b.kind, id: b.featured }, HERO_CANVAS.ground) : () => {};
    renderRates();
    sync();
  }

  function goBanner(delta: number): void {
    if (rite.running) return;
    bannerIndex = (bannerIndex + delta + GACHA_BANNERS.length) % GACHA_BANNERS.length;
    renderBanner();
  }

  dialog.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const nav = target.closest<HTMLElement>('[data-nav]');
    if (nav) goBanner(Number(nav.dataset.nav));
    const dot = target.closest<HTMLElement>('[data-dot]');
    if (dot) { bannerIndex = Number(dot.dataset.dot); renderBanner(); }
  });

  // swipe between banners on touch screens
  let swipeX: number | null = null;
  bannerEl.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') swipeX = e.clientX; });
  bannerEl.addEventListener('pointerup', (e) => {
    if (swipeX === null) return;
    const dx = e.clientX - swipeX;
    swipeX = null;
    if (Math.abs(dx) > 40) goBanner(dx < 0 ? 1 : -1);
  });
  bannerEl.addEventListener('pointercancel', () => { swipeX = null; });
  bannerEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') goBanner(-1);
    else if (e.key === 'ArrowRight') goBanner(1);
  });

  // ---- rates, pity, wallet
  function renderRates(): void {
    const b = banner();
    $('[data-rates]').innerHTML = GACHA_TIER_ORDER.slice().reverse().map((t) => {
      let names: string;
      if (b.kind === 'skin') {
        const R = SKIN_BANNER_REWARDS;
        names = t === 'mythic' ? `<b class="featured">${esc(featuredName(b))} ★</b> (${esc(gachaClassName(GACHA_SKIN_BY_ID[b.featured].classId))} skin)`
          : t === 'rare' ? esc(rewardName('item', b.rareWeapon))
            : t === 'uncommon' ? `${R.stoneQty[0]}–${R.stoneQty[1]} enchant stones, or a common equipment piece`
              : `${R.materialQty[0]}–${R.materialQty[1]} wild materials: ${R.materials.map((id) => esc(DROP_NAME[id] ?? id)).join(', ')}`;
      } else {
        names = poolOfTier(t).map((c) => c.id === b.featured
          ? `<b class="featured">${gachaClassName(c.id)} ★</b>` : gachaClassName(c.id)).join(', ');
      }
      return `<li style="--c:${GACHA_TIERS[t].ui}"><i></i><span>${esc(tierLabel(b.kind, t))}<br><small>${names}</small></span><b>${tierRate(b.kind, t)}%</b></li>`;
    }).join('');
  }

  function sync(): void {
    const p = store.state;
    const b = banner();
    $('[data-marks]').textContent = p.marks.toLocaleString();
    $('[data-shards]').textContent = p.gacha.shards.toLocaleString();
    for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-pull]')) {
      const n = Number(btn.dataset.pull);
      const price = n === 1 ? b.cost.single : b.cost.multi;
      btn.disabled = pending || rite.running || p.marks < price;
    }
    const pity = pityCount(p, b);
    const fill = Math.min(1, pity / GACHA_RULES.pityAt);
    const oil = $('[data-oil]');
    oil.style.setProperty('--fill', `${Math.round(fill * 100)}%`);
    oil.classList.toggle('hot', fill >= 0.8);
    const left = pityRemaining(p, b);
    $('[data-pity]').innerHTML = `<b>${pity} / ${GACHA_RULES.pityAt}</b> · full in ${left} summon${left === 1 ? '' : 's'}`;
    const count = currentTroopCount(p), limit = troopLimit(p);
    $('[data-roster]').textContent = b.kind === 'skin'
      ? (p.skins.owned.includes(b.featured)
        ? `You own ${featuredName(b)}. Another copy becomes ${GACHA_TIERS.mythic.shards} Soul Shards.`
        : 'Won skins are worn from Equipment → Skins. Items go to your bag.')
      : count >= limit
      ? `Roster full (${count} / ${limit}). New souls become Soul Shards.`
      : `Roster ${count} / ${limit}. A class you already recruited becomes Soul Shards.`;
    for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-nav], [data-dot]')) btn.disabled = rite.running;
  }

  // ---- the rite
  function showStage(on: boolean): void {
    bannerEl.hidden = on;
    stageEl.hidden = !on;
    if (on) { stopHero(); rite.play(); } else {
      rite.pause();
      rite.reset();
      hideCard();
      $('[data-results]').hidden = true;
      $('[data-back]').hidden = true;
      renderBanner();
    }
  }

  async function pull(count: number): Promise<void> {
    if (pending || rite.running) return;
    const b = banner();
    pending = true;
    $('[data-error]').hidden = true;
    sync();
    const seed = seedFromString(`${Date.now()}:${store.state.gacha.summons}:${Math.random()}`);
    const r = await store.commit((p) => summonClasses(p, b.id, count, seed, !isPartyLocked()));
    pending = false;
    if (!r.ok) {
      $('[data-error]').textContent = REASONS[r.reason] ?? 'The lantern would not light. Try again.';
      $('[data-error]').hidden = false;
      sync();
      return;
    }
    lastResults = r.results;
    lastKind = b.kind;
    $('[data-results-title]').textContent = b.kind === 'skin' ? 'Offerings received' : 'Souls answered';
    hideCard();
    $('[data-results]').hidden = true;
    $('[data-back]').hidden = true;
    $('[data-skip]').hidden = false;
    showStage(true);
    await (riteLoaded ??= rite.load());
    const plan: RiteResult[] = r.results.map(toRite);
    const started = rite.summon(plan);
    sync();
    await started;
    sync();
  }

  for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-pull]')) {
    btn.addEventListener('click', () => void pull(Number(btn.dataset.pull)));
  }
  $('[data-skip]').addEventListener('click', () => rite.skip());
  stageEl.addEventListener('click', (e) => {
    if (rite.running && !(e.target as HTMLElement).closest('button')) rite.skip();
  });
  $('[data-back]').addEventListener('click', () => showStage(false));

  function outcomeText(r: SummonResult): string {
    switch (r.outcome) {
      case 'recruited': return 'A new troop joins your roster';
      case 'unlocked': return 'New skin · wear it from Equipment → Skins';
      case 'item': return 'Added to your bag';
      default: return `Already yours · +${r.shards} Soul Shards`;
    }
  }
  const displayName = (r: SummonResult) => rewardName(r.kind, r.id) + (r.qty > 1 ? ` ×${r.qty}` : '');
  function quoteOf(r: SummonResult): string {
    if (r.kind === 'class') return GACHA_CLASS_BY_ID[r.id]?.quote ?? '';
    if (r.kind === 'skin') return GACHA_SKIN_BY_ID[r.id]?.quote ?? '';
    return getEquipmentDef(r.id)?.description ?? '';
  }

  function showCard(r: SummonResult | undefined): void {
    if (!r) return;
    const t = GACHA_TIERS[r.tier];
    const np = $('[data-nameplate]');
    np.style.setProperty('--tier-ink', t.ink);
    $('[data-np-tier]').textContent = tierLabel(lastKind, r.tier) + (r.featured ? ' · Featured' : '');
    $('[data-np-name]').textContent = displayName(r);
    np.classList.add('show');
    for (const q of [$('[data-quote]'), $('[data-quote-below]')]) {
      q.style.setProperty('--tier-color', t.ui);
      const quote = quoteOf(r);
      q.textContent = quote ? (r.kind === 'item' ? quote : `“${quote}”`) : '';
      const s = document.createElement('small');
      s.textContent = outcomeText(r);
      q.append(s);
      q.classList.add('show');
    }
  }
  function hideCard(): void {
    $('[data-nameplate]').classList.remove('show');
    $('[data-quote]').classList.remove('show');
    $('[data-quote-below]').classList.remove('show');
  }

  function showResults(best: number): void {
    const ol = $('[data-result-list]');
    ol.innerHTML = '';
    lastResults.forEach((r, i) => {
      const t = GACHA_TIERS[r.tier];
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'summon-res';
      b.style.setProperty('--c', t.ui);
      b.setAttribute('aria-pressed', String(i === best));
      const tierName = tierLabel(lastKind, r.tier);
      b.setAttribute('aria-label', `${displayName(r)}, ${tierName}, ${outcomeText(r)}`);
      let art: HTMLElement;
      if (r.kind === 'item') {
        const img = document.createElement('img');
        img.src = resolveGearIcon(r.id);
        img.alt = '';
        img.className = 'icon';
        art = img;
      } else {
        const cv = document.createElement('canvas');
        cv.width = 48;
        cv.height = 48;
        void drawAltarPortrait(cv, r, 46);
        art = cv;
      }
      const name = document.createElement('span');
      name.className = 'rn';
      name.textContent = rewardName(r.kind, r.id);
      const tier = document.createElement('span');
      tier.className = 'rt';
      tier.textContent = tierName;
      const badge = document.createElement('span');
      badge.className = `badge${r.outcome === 'shards' ? ' dupe' : ''}`;
      badge.textContent = r.outcome === 'recruited' || r.outcome === 'unlocked' ? 'New'
        : r.outcome === 'item' ? `×${r.qty}` : `+${r.shards} shards`;
      b.append(art, name, tier, badge);
      b.addEventListener('click', () => {
        if (rite.running) return;
        ol.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', 'true');
        if (stageEl.hidden) showStage(true);
        rite.showAtAltar(toRite(r));
        showCard(r);
      });
      li.append(b);
      ol.append(li);
    });
    $('[data-results]').hidden = false;
  }

  // ---- open and close
  function open(): void {
    if (dialog.open) return;
    dialog.showModal();
    showStage(false);
    void (riteLoaded ??= rite.load());
  }

  function close(): void {
    if (rite.running) { rite.skip(); return; }
    dialog.close();
  }

  $('[data-close]').addEventListener('click', close);
  dialog.addEventListener('cancel', (e) => {
    // Escape skips the rite first, then closes
    if (rite.running) { e.preventDefault(); rite.skip(); }
  });
  dialog.addEventListener('close', () => {
    stopHero();
    rite.pause();
    opener?.focus();
  });
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
  opener?.addEventListener('click', open);

  store.onChange(() => { if (dialog.open) sync(); });
  renderBanner();
  return { open, rite };
}
