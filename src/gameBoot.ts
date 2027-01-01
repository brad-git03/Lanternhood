import { loadEquippedSkins, setEquippedSkins } from './game/assets';
import Phaser from 'phaser';
import { CryptScene } from './game/CryptScene';
import { OverworldScene } from './game/OverworldScene';
import { Expedition } from './game/expedition';
import type { ProgressionStore } from './game/save';
import type { AuthAccount } from './auth/authService';
import {
  addLootItems,
  leveledUpTroopIds,
  recordWildFieldCombat,
  recordWorldOneScoutMeeting,
  recordJournalFlag,
  recordVisitedLocation,
  type Progression,
} from './sim/progression';
import { formatFieldStageName, hasFieldStages, type FieldStage } from './sim/fieldStages';
import type { TaskGoTarget } from './sim/adventurerRank';
import { canEnterHollowCitadel } from './sim/worldOne';
import { startLiveConfigSync } from './auth/liveConfig';
import { onDevConfigChange } from './sim/devConfig';
import { isFeatureUnlocked } from './sim/featureGates';
import { isVerifiedAdmin, onAdminAccessChange, refreshVerifiedAdmin, setVerifiedAdmin } from './ui/admin';
import { mountQuestTracker } from './ui/questTracker';
import { mountLanternQuestNpc } from './ui/lanternQuests';
import { mountClassLegacyNpc } from './ui/classLegacy';
import { CLASS_LEGACIES, classLegacyHuntsAtKill } from './sim/classLegacy';
import { evaluateLanternQuest, LANTERN_QUEST_NPCS, LANTERN_QUESTS, type LanternQuestNpc } from './sim/lanternQuests';
import { mountTutorialSpotlight } from './ui/tutorialSpotlight';
import { collectMonsterCards, diffBestiaryProgress } from './sim/monsterAlbum';
import { syncFieldCardLoadout, type FieldDropEvent } from './sim/fieldsEncounter';
import { syncLevelGapTroopLevels } from './sim/levelDifference';
import { CRYPT_ROOM } from './sim/room';
import { DUNGEON_NAME } from './sim/dungeon';
import { HOME_NAME } from './sim/home';
import { isPartyEditLocked, isWildMap, MAP_NAMES } from './sim/overworld';
import { mountHud } from './ui/hud';
import { mountDungeons } from './ui/dungeons';
import { mountFloatingHud } from './ui/floatingHud';
import { mountBagAndLogs } from './ui/bagShop';
import type { SummonHandle } from './ui/summon';
import { createManualClock } from './game/manualClock';
import { mountOverworld, type Location } from './ui/overworld';
import type { MapLoadingHandle } from './ui/mapLoading';
import { mountRaidUi, type RaidController } from './ui/raidUi';
import type { ArenaBattle } from './sim/battleArena';
import { mountDuel } from './ui/duel';
import type { BossRaidUiHandle } from './ui/bossRaidUi';
import type { GuildWarUiHandle } from './ui/guildWarUi';
import { mountAlbumNotifications } from './ui/monsterCards';
import { mountEquipLootBubble, type EquipLootBubbleHandle } from './ui/equipLootBubble';
import { installUiSounds, musicFor } from './ui/uiSounds';
import { sound } from './game/audio';

// Debug handle for browser verification.
declare global {
  interface Window {
    __lantern?: {
      sound: typeof sound;
      game: Phaser.Game;
      scene: CryptScene;
      store: ProgressionStore;
      expedition: Expedition;
      world: OverworldScene;
      raid?: RaidController;
      summon?: SummonHandle | { open(): void };
      equipLootBubble?: EquipLootBubbleHandle;
      travel?: (where: Location, stage?: FieldStage) => void;
      enterBossArena?: (bossId: import('./sim/bossRaid').RaidBossId, storyFinale?: boolean) => Promise<void>;
      enterGuildWar?: (tier: number) => Promise<void>;
      openDevPanel?: () => void;
    };
  }
}

export function bootGame(
  store: ProgressionStore,
  initialAccount: AuthAccount | null,
  mapLoading: MapLoadingHandle,
  recoverStaleAssets: () => Promise<void>,
): Promise<() => void> {
  return new Promise<() => void>((resolveBoot) => {
  const { width, height } = CRYPT_ROOM.world;
  const stage = document.getElementById('stage')!;
  const hud = document.getElementById('hud')!;
  const gameHost = document.getElementById('game')!;
  const compactCryptLayout = window.matchMedia(
    '(orientation: landscape) and (max-height: 500px), (orientation: portrait) and (max-width: 600px)',
  );
  let zoomSetting: number | 'auto' = 'auto';
  let location: Location = 'home';
  let activeFieldStage: FieldStage = 1;
  const LOCATION_NAMES: Record<Location, string> = {
    ...MAP_NAMES, home: 'Home', crypt: DUNGEON_NAME, bossraid: 'Boss Raid', guildwar: 'Guild War', dummytest: 'Dummy Test',
    battlearena: 'Battle Arena', duel: 'Free for All Duel',
  };

  if (initialAccount) {
    void refreshVerifiedAdmin();
  } else {
    setVerifiedAdmin(false);
  }

  function autoZoom(): number {
    const compact = location === 'crypt' && compactCryptLayout.matches;
    const viewport = compact ? gameHost : stage;
    const fit = Math.min(viewport.clientWidth / width, viewport.clientHeight / height);
    // Integer zoom whenever the room fits; on narrow screens shrink to keep it whole.
    return fit >= 1 ? Math.floor(fit) : Math.max(compact ? 0.15 : 0.25, fit);
  }

  const scene = new CryptScene();
  const world = new OverworldScene();
  const canAccessCrypt = () => isFeatureUnlocked('crypt', store.state, undefined, isVerifiedAdmin());
  const expedition = new Expedition(scene, store, canAccessCrypt);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width,
    height,
    pixelArt: true,
    roundPixels: true,
    // Laptops with two GPUs: ask the browser for the faster one.
    powerPreference: 'high-performance',
    backgroundColor: '#090b12',
    loader: { maxParallelDownloads: 64 },
    scale: { mode: Phaser.Scale.NONE, zoom: autoZoom() },
    scene: [scene, world],
  });

  window.__lantern = { sound, game, scene, store, expedition, world };

  /**
   * While a modal menu covers the game, draw the game only every third frame. The simulation
   * still updates every frame (headlessStep), so fights, mining and farming keep exact timing;
   * the canvas simply keeps showing its last drawn frame in between. This frees the GPU so the
   * menu itself scrolls and animates smoothly.
   */
  function throttleRenderBehindMenus(): void {
    const loop = game.loop as Phaser.Core.TimeStep & { callback: (time: number, delta: number) => void };
    const render = loop.callback;
    const update = game.headlessStep.bind(game);
    let skipped = 0;
    loop.callback = (time, delta) => {
      if (document.querySelector('dialog[open]:modal:not(.map-loading)') && skipped < 2) {
        skipped++;
        update(time, delta);
        return;
      }
      skipped = 0;
      render(time, delta);
    };
  }

  function applyZoom(): void {
    game.scale.setZoom(zoomSetting === 'auto' ? autoZoom() : zoomSetting);
  }

  function resize(): void {
    const crypt = location === 'crypt';
    // Overworld zooms between whole numbers render a larger canvas at the next whole zoom,
    // then shrink it to the stage with smooth scaling (see OverworldScene.renderScale).
    const renderScale = crypt ? 1 : world.renderScale;
    const w = crypt ? width : Math.max(1, Math.round(stage.clientWidth * renderScale));
    const h = crypt ? height : Math.max(1, Math.round(stage.clientHeight * renderScale));
    const sizeChanged = game.scale.width !== w || game.scale.height !== h;
    if (sizeChanged) {
      if (!crypt) world.resize(w, h);
      game.scale.resize(w, h);
    }
    game.canvas.style.imageRendering = renderScale > 1 ? 'auto' : 'pixelated';
    if (crypt) {
      scene.cameras.main.setSize(w, h);
      applyZoom();
    } else if (sizeChanged || game.scale.zoom !== 1 / renderScale) {
      game.scale.setZoom(1 / renderScale);
    }
  }

  // The loop callback only exists once Phaser starts its loop, just after READY.
  game.events.once(Phaser.Core.Events.STEP, throttleRenderBehindMenus);

  game.events.once(Phaser.Core.Events.READY, () => {
    // Ensure Phaser's InputManager treats touch-starts on the canvas as "over" immediately
    // so touchmove panning works reliably on mobile touchscreens.
    game.canvas.addEventListener('touchstart', () => {
      (game.input as unknown as { isOver: boolean }).isOver = true;
    }, { passive: true });

    let cryptLoaderHooked = false;
    const hookCryptLoader = () => {
      if (cryptLoaderHooked || !scene.load) return;
      cryptLoaderHooked = true;
      mapLoading.setProgress(18, 'Loading hero & combat assets…');
      scene.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => {
        mapLoading.setProgress(18 + Math.round(p * 47), 'Loading hero & combat assets…');
      });
    };
    hookCryptLoader();
    scene.events.once(Phaser.Scenes.Events.START, hookCryptLoader);

    scene.events.once(Phaser.Scenes.Events.CREATE, async () => {
      game.scene.sleep('crypt');
      mapLoading.setProgress(65, 'Loading Home…');
      let activeAccount = initialAccount;
      setEquippedSkins(store.state.skins.equipped);
      let prevProg = store.state;
      store.onChange((p) => {
        setEquippedSkins(p.skins.equipped);
        loadEquippedSkins(location === 'crypt' ? scene : world);
        const leveled = leveledUpTroopIds(prevProg, p);
        prevProg = p;
        if (leveled.length > 0) {
          if (location === 'crypt') scene.playLevelUp(leveled);
          else world.playLevelUp(leveled);
        }
      });
      installUiSounds(store);
      sound.setMusic(musicFor(location));
      let ready = false;
      let enteredCrypt = false;
      let raidController: RaidController | null = null;
      let bossRaidUi: BossRaidUiHandle | null = null;
      let bossRaidPromise: Promise<BossRaidUiHandle> | null = null;
      let guildWarUi: GuildWarUiHandle | null = null;
      let guildWarPromise: Promise<GuildWarUiHandle> | null = null;
      let dummyTestUi: { setActive(active: boolean): void } | null = null;
      let dummyTestPromise: Promise<{ setActive(active: boolean): void }> | null = null;
      let battleArenaUi: { openSetup(): void; hideBattle(): void } | null = null;
      let battleArenaPromise: Promise<{ openSetup(): void; hideBattle(): void }> | null = null;

      const ensureDummyTestUi = () => {
        if (dummyTestUi) return Promise.resolve(dummyTestUi);
        if (!dummyTestPromise) {
          dummyTestPromise = import('./ui/dummyTestUi').then(({ mountDummyTest }) => {
            dummyTestUi = mountDummyTest(document.getElementById('app')!, world, store);
            return dummyTestUi;
          });
        }
        return dummyTestPromise;
      };

      const titleBanner = document.createElement('div');
      titleBanner.id = 'map-title-banner';
      titleBanner.className = 'map-title-banner';
      titleBanner.setAttribute('aria-hidden', 'true');
      const titleText = document.createElement('span');
      titleText.className = 'map-title-text';
      titleBanner.append(titleText);
      stage.append(titleBanner);
      const duelOpener = document.createElement('button');
      duelOpener.type = 'button';
      duelOpener.className = 'duel-home-button';
      duelOpener.textContent = 'Free for All Duel';
      duelOpener.setAttribute('aria-haspopup', 'dialog');
      duelOpener.setAttribute('aria-controls', 'duel-dialog');
      duelOpener.hidden = true;
      stage.append(duelOpener);
      let bannerTimer: number | undefined;
      const showMapTitle = (where: Location, displayName?: string) => {
        titleText.textContent = displayName ?? (where === 'home'
          ? HOME_NAME
          : isWildMap(where) && hasFieldStages(where)
            ? formatFieldStageName(LOCATION_NAMES[where], activeFieldStage)
            : LOCATION_NAMES[where]);
        titleBanner.classList.add('visible');
        if (bannerTimer !== undefined) window.clearTimeout(bannerTimer);
        bannerTimer = window.setTimeout(() => {
          titleBanner.classList.remove('visible');
          bannerTimer = undefined;
        }, 2400);
      };
      const showDestination = (where: Location, label: string) => {
        const fromCrypt = location === 'crypt';
        if (fromCrypt) game.scene.sleep('crypt');
        else if (where === 'crypt') game.scene.sleep('overworld');
        if (isWildMap(location) && where === 'crypt') world.clearFieldsParty();
        location = where;
        document.getElementById('app')!.classList.toggle('duel-playing', where === 'duel');
        duelOpener.hidden = where !== 'home';
        if (where !== 'dummytest') dummyTestUi?.setActive(false);
        if (where !== 'battlearena') battleArenaUi?.hideBattle();
        bossRaidUi?.setActive(false);
        guildWarUi?.setActive(false);
        hud.hidden = where !== 'crypt';
        stage.classList.toggle('overworld-stage', where !== 'crypt');
        stage.tabIndex = where === 'crypt' ? -1 : 0;
        stage.setAttribute('aria-label', label);
        sound.ui('ui_travel');
        sound.setMusic(musicFor(where));
        resize();
      };
      const afterRender = () => new Promise<void>((resolve) => {
        game.events.once(Phaser.Core.Events.POST_RENDER, () => resolve());
      });
      const switchLocation = async (where: Location, label: string, prepare: () => void, displayName?: string) => {
        if (location === 'crypt' && where !== 'crypt') expedition.stopAuto();
        await mapLoading.show(where, displayName ?? LOCATION_NAMES[where], () => {
          showDestination(where, label);
          prepare();
          showLocation(where);
          floatingHud.refresh();
          dungeons.refresh();
          refreshBagAndLogs();
          raidController?.setLocation(where);
          return afterRender();
        });
        showMapTitle(where, displayName);
      };
      const ensureBossRaidUi = () => {
        if (bossRaidUi) return Promise.resolve(bossRaidUi);
        if (!bossRaidPromise) {
          bossRaidPromise = import('./ui/bossRaidUi').then(({ mountBossRaidUi }) => {
            bossRaidUi = mountBossRaidUi(document.getElementById('app')!, world, store, travel, enterBossArena, notifyAlbum);
            return bossRaidUi;
          });
        }
        return bossRaidPromise;
      };
      const ensureGuildWarUi = () => {
        if (guildWarUi) return Promise.resolve(guildWarUi);
        if (!guildWarPromise) {
          guildWarPromise = import('./ui/guildWarUi').then(({ mountGuildWarUi }) => {
            guildWarUi = mountGuildWarUi(document.getElementById('app')!, world, store, travel, enterGuildWar);
            return guildWarUi;
          });
        }
        return guildWarPromise;
      };
      const ensureBattleArenaUi = () => {
        if (battleArenaUi) return Promise.resolve(battleArenaUi);
        if (!battleArenaPromise) {
          battleArenaPromise = import('./ui/battleArenaUi').then(({ mountBattleArena }) => {
            battleArenaUi = mountBattleArena(
              document.getElementById('app')!,
              document.querySelector<HTMLButtonElement>('#floating-battle-arena-btn')!,
              world,
              enterBattleArena,
              () => void travel('home'),
            );
            return battleArenaUi;
          });
        }
        return battleArenaPromise;
      };

      const travel = async (where: Location, stage?: FieldStage, openCryptSelector = true) => {
        if (!ready || mapLoading.active || where === 'duel' || (location === 'duel' && where !== 'home')) return;
        if (where === 'crypt' && !canAccessCrypt()) return;
        if (where === 'bossraid') {
          const ui = await ensureBossRaidUi();
          ui.openSelector();
          return;
        }
        if (where === 'guildwar') {
          const ui = await ensureGuildWarUi();
          ui.openSelector();
          return;
        }
        if (where === 'battlearena') {
          if (!isVerifiedAdmin()) return;
          const ui = await ensureBattleArenaUi();
          ui.openSetup();
          return;
        }
        if (where === 'dummytest' && !isVerifiedAdmin()) return;
        const nextStage: FieldStage = isWildMap(where) ? (stage ?? 1) : activeFieldStage;
        if (location === where && (!isWildMap(where) || nextStage === activeFieldStage)) {
          if (where === 'town' && store.state.journalFlags.worldOneAldrenDefeated && !store.state.journalFlags.worldOneReturned) {
            void store.commit((p) => recordVisitedLocation(p, where));
          }
          return;
        }
        if (isWildMap(where)) activeFieldStage = nextStage;
        const fromTemporaryMap = location === 'dummytest' || location === 'battlearena' || location === 'duel';
        const firstCryptVisit = where === 'crypt' && !enteredCrypt;
        const label = where === 'crypt' ? 'Crypt encounter' : 'Map. Use arrow keys to pan.';
        if (where === 'dummytest') await ensureDummyTestUi();
        await switchLocation(where, label, () => {
          if (where === 'dummytest') {
            game.scene.wake('overworld');
            world.enterDummyArena(store.state.worldSeed ?? 0);
            dummyTestUi?.setActive(true);
          } else if (where === 'crypt') {
            if (fromTemporaryMap) world.setMap('home', store.state.worldSeed ?? 0, store.state.townDistricts);
            if (firstCryptVisit || expedition.phase === 'idle') expedition.enterLobby();
            game.scene.wake('crypt');
          } else {
            world.setMap(where, store.state.worldSeed ?? 0, store.state.townDistricts);
            if (isWildMap(where)) world.deployFieldsParty(store.state, activeFieldStage);
            game.scene.wake('overworld');
            world.recenter();
          }
        });
        void store.commit((p) => recordVisitedLocation(p, where));
        tutorialSpotlight?.refresh();
        if (firstCryptVisit) {
          enteredCrypt = true;
          if (openCryptSelector && canAccessCrypt()) expedition.onSelectorRequest?.();
        }
        if (where === 'crypt' && !canAccessCrypt()) void travel('home');
      };
      const enterBossArena = async (bossId: import('./sim/bossRaid').RaidBossId, storyFinale = false) => {
        if (!ready || mapLoading.active || (storyFinale && !canEnterHollowCitadel(store.state))) return;
        const ui = await ensureBossRaidUi();
        await switchLocation('bossraid', storyFinale ? 'Hollow Citadel' : 'Boss Raid arena', () => {
          game.scene.wake('overworld');
          world.enterBossRaid(bossId, store.state, { storyFinale });
          ui.setActive(true);
          world.recenter();
        }, storyFinale ? 'Hollow Citadel' : undefined);
      };
      const enterGuildWar = async (tier: number) => {
        if (!ready || mapLoading.active) return;
        const ui = await ensureGuildWarUi();
        await switchLocation('guildwar', 'Guild War battleground', () => {
          game.scene.wake('overworld');
          world.enterGuildWar(tier, store.state);
          world.beginGuildWarFight();
          ui.setActive(true);
          world.recenter();
        });
      };
      const enterBattleArena = async (battle: ArenaBattle): Promise<boolean> => {
        if (!ready || mapLoading.active || !isVerifiedAdmin()) return false;
        if (location === 'battlearena' && world.getBattleArenaMapSeed() === battle.mapSeed) {
          world.enterBattleArena(battle);
        } else {
          await switchLocation('battlearena', 'Battle Arena battlefield. Use arrow keys or drag to pan.', () => {
            game.scene.wake('overworld');
            world.enterBattleArena(battle, true);
            world.recenter();
          });
          world.setBattleArenaPaused(false);
        }
        return true;
      };
      store.onChange((p) => {
        const savedLevel = (id: string) => p.troopProgress[id]?.level;
        if (world.activeFields) {
          syncLevelGapTroopLevels(world.activeFields.encounter, savedLevel);
          syncFieldCardLoadout(world.activeFields, p);
        }
        world.syncSkillLoadout(p);
        if (expedition.phase === 'fighting') {
          syncLevelGapTroopLevels(scene.encounter, savedLevel);
          scene.syncSkillLoadout(p);
        }
        world.setCrispZoom(p.crispZoom);
        world.setWalkerEquipment(p.equipped);
        world.setActiveParty(p.activeParty, p.formationPattern);
        world.setHome(p.home);
        if (location !== 'bossraid' && location !== 'guildwar' && location !== 'dummytest' && location !== 'battlearena' && location !== 'duel') {
          world.setMap(world.mapId, p.worldSeed ?? 0, p.townDistricts);
        }
      });
      world.setWalkerEquipment(store.state.equipped);
      world.setActiveParty(store.state.activeParty, store.state.formationPattern);
      world.setCrispZoom(store.state.crispZoom);
      world.setHome(store.state.home);
      world.setMap('home', store.state.worldSeed ?? 0, store.state.townDistricts);
      const notifyAlbum = mountAlbumNotifications(document.getElementById('app')!);
      expedition.onAlbumEvents = notifyAlbum;
      const equipLootBubble = mountEquipLootBubble(document.getElementById('app')!, store, () => {
        floatingHud.refresh();
      });
      const pendingDrops: FieldDropEvent[] = [];
      let bankingDrops = false;
      async function bankFieldDrops(): Promise<void> {
        if (bankingDrops || !pendingDrops.length) return;
        bankingDrops = true;
        const batch = pendingDrops.splice(0);
        const totals: Record<string, number> = {};
        for (const event of batch) {
          for (const { itemId, qty } of event.drops) totals[itemId] = (totals[itemId] ?? 0) + qty;
        }
        const cards = batch.flatMap((event) => event.card ? [event.card] : []);
        let retry = false;
        let applied: Progression | undefined;
        try {
          await store.commit((p) => {
            const seed = ((Date.now() ^ (Object.keys(p.equipInstances ?? {}).length * 2654435761)) >>> 0) || 1;
            const loot = addLootItems(p, totals, { rollRandomOptions: true, seed });
            const result = cards.length ? collectMonsterCards(loot.ok ? loot.state : p, cards) : loot;
            if (result.ok) applied = result.state;
            return result;
          });
        } catch {
          // The store publishes its state before notifying listeners.
          if (!applied || applied.items !== store.state.items || applied.equipInstances !== store.state.equipInstances || applied.monsterAlbum !== store.state.monsterAlbum) {
            pendingDrops.unshift(...batch);
            retry = true;
          }
        } finally {
          bankingDrops = false;
        }
        if (retry) window.setTimeout(() => void bankFieldDrops(), 2000);
        else if (pendingDrops.length) void bankFieldDrops();
      }
      world.onFieldsDrops((events) => {
        const seenUnlocked = new Set(store.state.monsterAlbum.unlocked);
        const cardEvents: Array<{ id: import('./sim/monsterCards').MonsterCardId; isNew: boolean }> = [];
        for (const event of events) {
          if (event.card) {
            const isNew = !seenUnlocked.has(event.card);
            seenUnlocked.add(event.card);
            cardEvents.push({ id: event.card, isNew });
          }
        }
        if (cardEvents.length) {
          notifyAlbum({ newlyDiscovered: [], newlyReachedMilestones: [], cards: cardEvents });
        }
        pendingDrops.push(...events);
        void bankFieldDrops();
      });
      world.onFieldsKills(({ mapId, stage, kills, monsterKills, bossDefeated, deployed }) => {
        const eligible = classLegacyHuntsAtKill(store.state, mapId, deployed);
        const beforeAlbum = store.state.monsterAlbum;
        async function saveKills(): Promise<void> {
          let writtenStageKills: Progression['fieldStageKills'] | undefined;
          try {
            const res = await store.commit((p) => {
              const result = recordWildFieldCombat(p, mapId, stage ?? 1, kills, monsterKills, bossDefeated, eligible);
              if (result.ok) writtenStageKills = result.state.fieldStageKills;
              return result;
            });
            if (!res.ok) return;
            const diff = diffBestiaryProgress(beforeAlbum, res.state.monsterAlbum);
            if (diff.newlyDiscovered.length || diff.newlyReachedMilestones.length) notifyAlbum({ ...diff, cards: [] });
          } catch (error) {
            // A listener can throw after the store publishes a successful commit.
            if (eligible.length && writtenStageKills !== store.state.fieldStageKills) {
              window.setTimeout(() => void saveKills(), 2000);
            } else {
              console.error('Could not record field kill batch', error);
            }
          }
        }
        void saveKills();
      });
      const handleElementalAdvantageHit = () => {
        if (store.state.journalFlags?.elementalAdvantageHit) return;
        void store.commit((p) => recordJournalFlag(p, 'elementalAdvantageHit'));
      };
      world.onElementalAdvantageHit = handleElementalAdvantageHit;
      scene.onElementalAdvantageHit = () => {
        if (expedition.mode !== 'run') return;
        handleElementalAdvantageHit();
      };
      let tutorialSpotlight: ReturnType<typeof mountTutorialSpotlight> | null = null;
      let questTracker: ReturnType<typeof mountQuestTracker> | null = null;
      const dungeons = mountDungeons({
        appRoot: document.getElementById('app')!,
        expedition, scene, store,
        isInCrypt: () => location === 'crypt',
        enterCrypt: () => travel('crypt', undefined, false),
        returnHome: () => { void travel('home'); },
      });
      // The floating HUD owns buttons the overworld wires up (e.g. Workers), so mount it first.
      const floatingHud = mountFloatingHud({
        appRoot: document.getElementById('app')!,
        scene,
        world,
        store,
        getLocation: () => location,
        getActiveFieldStage: () => activeFieldStage,
        isWorldReady: () => ready,
        onTravel: travel,
        onOpenDungeons: dungeons.open,
        onZoom: (z) => { zoomSetting = z; applyZoom(); },
        onOpenJournal: () => questTracker?.openJournal(),
        onReplayTutorial: () => tutorialSpotlight?.resetWelcome(),
        getAccount: () => activeAccount,
        onAccountChange: (next) => {
          activeAccount = next;
          if (next) void refreshVerifiedAdmin();
          else setVerifiedAdmin(false);
        },
      });
      onAdminAccessChange((isAdmin) => {
        floatingHud.refresh();
        dungeons.refresh();
        questTracker?.refresh();
        tutorialSpotlight?.refresh();
        if ((!isAdmin && (location === 'dummytest' || location === 'battlearena'))
          || (location === 'crypt' && !canAccessCrypt())) {
          void travel('home');
        }
      });
      onDevConfigChange(() => {
        dungeons.refresh();
        if (location === 'crypt' && !canAccessCrypt()) void travel('home');
      });
      startLiveConfigSync(() => {
        floatingHud.refresh();
        questTracker?.refresh();
        tutorialSpotlight?.refresh();
      });
      const handleGoTarget = (target: TaskGoTarget) => {
        const stageMatch = /^(fields|forest|steppe|mirewood|frostveil)-0([1-5])$/.exec(target);
        if (stageMatch) {
          void travel(stageMatch[1] as 'fields' | 'forest' | 'steppe' | 'mirewood' | 'frostveil', Number(stageMatch[2]) as 1 | 2 | 3 | 4 | 5);
        } else if (target === 'hollow-citadel') void enterBossArena('hollow-regent', true);
        else if (target === 'tutorial') void travel('tutorial');
        else if (target === 'market') window.dispatchEvent(new CustomEvent('lantern:open-tool-shop'));
        else if (target === 'deploy-party') {
          if (isPartyEditLocked(location)) {
            void travel('home').then(() => {
              document.querySelector<HTMLButtonElement>('#floating-troops-btn')?.click();
            });
          } else {
            document.querySelector<HTMLButtonElement>('#floating-troops-btn')?.click();
          }
        }
        else if (target === 'town') void travel('town');
        else if (target === 'steppetown') void travel('steppetown');
        else if (target === 'frostveiltown') void travel('frostveiltown');
        else if (target === 'crypt') void travel('crypt');
        else if (target === 'troops') document.querySelector<HTMLButtonElement>('#floating-troops-btn')?.click();
        else if (target === 'bag') document.querySelector<HTMLButtonElement>('#floating-bag-btn')?.click();
        else if (target === 'shop') document.querySelector<HTMLButtonElement>('#floating-shop-btn')?.click();
        else if (target === 'summon') document.querySelector<HTMLButtonElement>('#floating-summon-btn')?.click();
        else if (target === 'workers') document.querySelector<HTMLButtonElement>('#floating-workers-btn')?.click();
        else if (target === 'enchanting') document.querySelector<HTMLButtonElement>('#floating-enchant-btn')?.click();
        else if (target === 'raids') document.querySelector<HTMLButtonElement>('#floating-raids-btn')?.click();
        else if (target === 'boss-raid') document.querySelector<HTMLButtonElement>('#floating-boss-raid-btn')?.click();
        else if (target === 'guild-war') document.querySelector<HTMLButtonElement>('#floating-guild-war-btn')?.click();
      };
      questTracker = mountQuestTracker({
        appRoot: document.getElementById('app')!,
        questHost: floatingHud.questHost,
        store,
        onGoTarget: handleGoTarget,
        onVisitQuestNpc: (npc) => {
          void travel('town').then(() => {
            if (location === 'town' && !mapLoading.active) world.visitLanternQuestNpc(npc);
          });
        },
        onFindClassLegacyNpc: (id) => {
          const def = CLASS_LEGACIES.find((quest) => quest.id === id);
          if (!def) return;
          const map = def.npc.map;
          if (location === map) world.findClassLegacyNpc(def);
          else if (isFeatureUnlocked(map, store.state, undefined, isVerifiedAdmin())) {
            void travel(map).then(() => {
              if (location === map && !mapLoading.active) world.findClassLegacyNpc(def);
            });
          }
        },
        onReplayTutorial: () => tutorialSpotlight?.resetWelcome(),
      });
      const questNpc = mountLanternQuestNpc(
        document.getElementById('app')!, store, () => questTracker?.openJournal('quests'), () => world.openTownBlacksmith(),
      );
      const legacyNpc = mountClassLegacyNpc(document.getElementById('app')!, store, () => world.openTownBlacksmith(true));
      world.onClassLegacyNpc((def) => {
        if (location === def.npc.map && !mapLoading.active) legacyNpc.open(def);
      });
      world.onLanternQuestNpc((npc) => {
        const p = store.state;
        if (npc === 'lantern-scout' && p.journalChapter === 1 && !p.journalFlags.worldOneScoutMet
          && !p.claimedRankTasks.includes('c1-visit-town')) {
          void store.commit(recordWorldOneScoutMeeting).then((result) => {
            if (result.ok) questTracker?.openJournal('chapters');
            else questNpc.open(npc);
          });
          return;
        }
        if (npc === 'lantern-scout' && p.journalChapter === 6 && !p.journalFlags.worldOneFinalBriefing) {
          void store.commit(recordWorldOneScoutMeeting).then((result) => {
            if (result.ok) questTracker?.openJournal('chapters');
            else questNpc.open(npc);
          });
          return;
        }
        questNpc.open(npc);
      });
      function refreshQuestMarkers(p: Progression): void {
        const markers: Partial<Record<LanternQuestNpc, string>> = {};
        for (const npc of Object.keys(LANTERN_QUEST_NPCS) as LanternQuestNpc[]) {
          const statuses = LANTERN_QUESTS.filter((quest) => quest.npc === npc)
            .map((quest) => evaluateLanternQuest(p, quest).status);
          if (statuses.includes('ready')) markers[npc] = '?';
          else if (statuses.includes('available')) markers[npc] = '!';
        }
        if ((p.journalChapter === 1 && !p.journalFlags.worldOneScoutMet
          && !p.claimedRankTasks.includes('c1-visit-town'))
          || (p.journalChapter === 6 && !p.journalFlags.worldOneFinalBriefing)) {
          markers['lantern-scout'] = '!';
        }
        world.setLanternQuestMarkers(markers);
        world.refreshClassLegacyMarkers(p);
      }
      store.onChange(refreshQuestMarkers);
      refreshQuestMarkers(store.state);
      tutorialSpotlight = mountTutorialSpotlight({
        appRoot: document.getElementById('app')!,
        store,
        getLocation: () => location,
        revealQuest: floatingHud.revealQuest,
      });

      // Lazy-mount optional admin Battle Arena when clicked.
      const battleArenaBtn = document.querySelector<HTMLButtonElement>('#floating-battle-arena-btn');
      if (battleArenaBtn) {
        const onFirstBattleArenaClick = () => {
          void ensureBattleArenaUi().then((ui) => ui.openSetup());
        };
        battleArenaBtn.addEventListener('click', onFirstBattleArenaClick, { once: true });
      }

      const showLocation = mountOverworld(document.getElementById('world-hud')!, world, store, travel, () => mapLoading.active);
      let duelTransition: Promise<void> | undefined;
      const duel = mountDuel({
        opener: duelOpener, stage, world,
        enter: (settings, seed, entrants, side) => {
          const transition = switchLocation('duel', 'Free for All Duel arena', () => {
            game.scene.wake('overworld');
            world.enterDuelArena(settings.theme, seed, entrants, side);
          });
          duelTransition = transition;
          return transition.finally(() => { if (duelTransition === transition) duelTransition = undefined; });
        },
        exit: () => {
          // A room may close while its arena is still loading.
          void (duelTransition ?? Promise.resolve()).catch(() => {}).then(() => travel('home'));
        },
      });
      const isPartyLocked = () => isPartyEditLocked(location);
      const refreshBagAndLogs = mountBagAndLogs(store, game.textures, isPartyLocked);
      const manualClock = createManualClock(store, () => isWildMap(location)
        || (location === 'crypt' && expedition.phase === 'fighting' && !scene.paused)
        || (location === 'bossraid' && world.getBossRaid()?.phase === 'fighting')
        || (location === 'guildwar' && world.getGuildWar()?.phase === 'fighting')
        || (location === 'home' && !!world.activeRaid && !world.activeRaid.outcome));
      world.getActiveManuals = manualClock.activeForCombat;
      expedition.getActiveManuals = manualClock.activeForCombat;
      game.events.on(Phaser.Core.Events.PRE_STEP, (time: number) => manualClock.step(time));

      // Lazy-mount Shop modal on first click.
      const shopBtn = document.querySelector<HTMLButtonElement>('#floating-shop-btn');
      if (shopBtn) {
        let shopMounted = false;
        shopBtn.addEventListener('click', () => {
          if (shopMounted) return;
          shopMounted = true;
          void import('./ui/shop').then(({ mountShop }) => {
            mountShop(store, manualClock, isPartyLocked);
            shopBtn.click();
          });
        }, { once: true });
      }

      // Lazy-mount Summon modal (and pixelfx/summonRite) on first click or debug handle call.
      let summonHandle: SummonHandle | null = null;
      let summonPromise: Promise<SummonHandle> | null = null;
      const ensureSummon = () => {
        if (summonHandle) return Promise.resolve(summonHandle);
        if (!summonPromise) {
          summonPromise = import('./ui/summon').then(({ mountSummon }) => {
            summonHandle = mountSummon(store, isPartyLocked);
            if (window.__lantern) window.__lantern.summon = summonHandle;
            return summonHandle;
          });
        }
        return summonPromise;
      };
      const summonBtn = document.querySelector<HTMLButtonElement>('#floating-summon-btn');
      if (summonBtn) {
        summonBtn.addEventListener('click', () => {
          void ensureSummon().then((s) => s.open());
        }, { once: true });
      }
      const lazySummonProxy = {
        open: () => { void ensureSummon().then((s) => s.open()); },
      };

      raidController = mountRaidUi(world, store, () => location, () => travel('home'));
      if (window.__lantern) {
        Object.assign(window.__lantern, {
          summon: lazySummonProxy,
          raid: raidController,
          travel,
          enterBossArena,
          enterGuildWar,
          equipLootBubble,
        });
      }
      mountHud(hud, {
        scene,
        expedition,
        store,
        onZoom: (z) => { zoomSetting = z; applyZoom(); },
      });
      stage.classList.add('overworld-stage');
      stage.tabIndex = 0;
      stage.setAttribute('aria-label', 'Map. Use arrow keys to pan.');
      stage.addEventListener('keydown', (event) => { if (location !== 'crypt' && location !== 'duel') world.handleKey(event); });
      world.onRenderScaleChange(() => resize());
      resize();
      new ResizeObserver(resize).observe(stage);
      new ResizeObserver(() => {
        if (location === 'crypt' && compactCryptLayout.matches && zoomSetting === 'auto') applyZoom();
      }).observe(gameHost);
      compactCryptLayout.addEventListener('change', () => window.setTimeout(resize, 60));
      window.addEventListener('orientationchange', () => window.setTimeout(resize, 100));
      let bootLoadErrors = 0;
      const onBootLoadError = () => {
        if (ready) return;
        bootLoadErrors++;
        if (bootLoadErrors >= 3) void recoverStaleAssets();
      };
      world.events.once(Phaser.Scenes.Events.START, () => {
        world.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onBootLoadError);
        world.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => {
          mapLoading.setProgress(65 + Math.round(p * 30), 'Loading Home…');
        });
      });
      world.events.once(Phaser.Scenes.Events.CREATE, () => {
        world.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onBootLoadError);
        ready = true;
        duelOpener.hidden = false;
        mapLoading.setProgress(96, 'Preparing world…');
        floatingHud.refresh();
        questTracker?.refresh();
        tutorialSpotlight?.refresh();
        void afterRender().then(() => {
          mapLoading.setProgress(99, 'Preparing world…');
          resolveBoot(() => { showMapTitle('home'); duel.resume(); });
        });
      });
      game.scene.run('overworld');
    });
  });
  });
}
