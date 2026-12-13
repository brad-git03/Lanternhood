import type { AdminPlayerFullSave, AdminPlayerRecord } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

interface DemoSeed {
  username: string;
  playerName: string;
  starter: 'warden' | 'wizard' | 'priest' | 'rogue';
  party: string[];
  rank: number;
  level: number;
  chapter: number;
  crypt: number;
  guildRank: number;
  trophies: number;
  marks: number;
  cyan: number;
  purple: number;
  summons: number;
  verified: boolean;
  hasSave: boolean;
  onboarded: boolean;
  createdDaysAgo: number;
  activeHoursAgo: number | null;
  isAdmin?: boolean;
}

const DEMO_SEEDS: DemoSeed[] = [
  { username: 'kazen_admin', playerName: 'Kazen', starter: 'warden', party: ['warden', 'wizard', 'priest', 'archer'], rank: 9, level: 26, chapter: 7, crypt: 10, guildRank: 5, trophies: 420, marks: 1840, cyan: 245, purple: 132, summons: 64, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 34, activeHoursAgo: 1, isAdmin: true },
  { username: 'solaris_v', playerName: 'Solaris', starter: 'wizard', party: ['warden', 'wizard', 'priest', 'rogue'], rank: 8, level: 22, chapter: 7, crypt: 10, guildRank: 5, trophies: 380, marks: 1420, cyan: 190, purple: 98, summons: 52, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 31, activeHoursAgo: 3 },
  { username: 'nyx_blade', playerName: 'NyxBlade', starter: 'rogue', party: ['warden', 'rogue', 'priest', 'archer'], rank: 7, level: 19, chapter: 6, crypt: 9, guildRank: 4, trophies: 295, marks: 980, cyan: 142, purple: 76, summons: 41, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 28, activeHoursAgo: 6 },
  { username: 'aldric_sun', playerName: 'Aldric', starter: 'warden', party: ['warden', 'wizard', 'priest'], rank: 7, level: 18, chapter: 6, crypt: 8, guildRank: 4, trophies: 260, marks: 870, cyan: 118, purple: 64, summons: 35, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 26, activeHoursAgo: 14 },
  { username: 'seraphina', playerName: 'Seraphina', starter: 'priest', party: ['warden', 'priest', 'wizard', 'archer'], rank: 6, level: 16, chapter: 5, crypt: 7, guildRank: 3, trophies: 210, marks: 760, cyan: 96, purple: 52, summons: 31, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 24, activeHoursAgo: 20 },
  { username: 'kael_ember', playerName: 'Kael', starter: 'warden', party: ['warden', 'wizard', 'priest'], rank: 6, level: 15, chapter: 5, crypt: 6, guildRank: 3, trophies: 185, marks: 620, cyan: 84, purple: 41, summons: 27, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 22, activeHoursAgo: 36 },
  { username: 'vesper_arc', playerName: 'Vesper', starter: 'wizard', party: ['warden', 'wizard', 'rogue'], rank: 5, level: 13, chapter: 4, crypt: 5, guildRank: 3, trophies: 140, marks: 540, cyan: 70, purple: 33, summons: 22, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 19, activeHoursAgo: 48 },
  { username: 'thorne_oak', playerName: 'Thorne', starter: 'warden', party: ['warden', 'archer', 'priest'], rank: 5, level: 12, chapter: 4, crypt: 5, guildRank: 2, trophies: 115, marks: 490, cyan: 62, purple: 28, summons: 19, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 17, activeHoursAgo: 72 },
  { username: 'lyra_frost', playerName: 'Lyra', starter: 'wizard', party: ['wizard', 'priest', 'warden'], rank: 4, level: 10, chapter: 4, crypt: 4, guildRank: 2, trophies: 90, marks: 410, cyan: 55, purple: 22, summons: 16, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 15, activeHoursAgo: 10 },
  { username: 'draven_99', playerName: 'Draven', starter: 'rogue', party: ['rogue', 'warden', 'priest'], rank: 4, level: 9, chapter: 3, crypt: 3, guildRank: 2, trophies: 65, marks: 320, cyan: 44, purple: 18, summons: 14, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 13, activeHoursAgo: 96 },
  { username: 'mira_glow', playerName: 'Mira', starter: 'priest', party: ['priest', 'warden', 'wizard'], rank: 4, level: 8, chapter: 3, crypt: 3, guildRank: 2, trophies: 50, marks: 295, cyan: 39, purple: 14, summons: 12, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 12, activeHoursAgo: 5 },
  { username: 'corvus_x', playerName: 'Corvus', starter: 'rogue', party: ['rogue', 'warden'], rank: 3, level: 7, chapter: 3, crypt: 2, guildRank: 1, trophies: 30, marks: 245, cyan: 31, purple: 11, summons: 10, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 11, activeHoursAgo: 120 },
  { username: 'rowan_ash', playerName: 'Rowan', starter: 'warden', party: ['warden', 'wizard'], rank: 3, level: 6, chapter: 2, crypt: 2, guildRank: 1, trophies: 20, marks: 210, cyan: 28, purple: 9, summons: 8, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 10, activeHoursAgo: 18 },
  { username: 'elara_mist', playerName: 'Elara', starter: 'wizard', party: ['wizard', 'warden'], rank: 3, level: 5, chapter: 2, crypt: 1, guildRank: 1, trophies: 10, marks: 180, cyan: 22, purple: 7, summons: 7, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 9, activeHoursAgo: 8 },
  { username: 'garrick_m', playerName: 'Garrick', starter: 'warden', party: ['warden', 'priest'], rank: 2, level: 4, chapter: 2, crypt: 1, guildRank: 1, trophies: 0, marks: 145, cyan: 18, purple: 5, summons: 5, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 8, activeHoursAgo: 144 },
  { username: 'fiora_k', playerName: 'Fiora', starter: 'rogue', party: ['rogue'], rank: 2, level: 4, chapter: 2, crypt: 1, guildRank: 1, trophies: 0, marks: 120, cyan: 14, purple: 4, summons: 4, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 7, activeHoursAgo: 30 },
  { username: 'brennan_w', playerName: 'Brennan', starter: 'warden', party: ['warden'], rank: 2, level: 3, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 90, cyan: 10, purple: 2, summons: 3, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 6, activeHoursAgo: 12 },
  { username: 'sylvia_l', playerName: 'Sylvia', starter: 'priest', party: ['priest'], rank: 2, level: 3, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 75, cyan: 8, purple: 2, summons: 2, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 5, activeHoursAgo: 40 },
  { username: 'orion_star', playerName: 'Orion', starter: 'wizard', party: ['wizard'], rank: 1, level: 2, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 40, cyan: 4, purple: 0, summons: 1, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 4, activeHoursAgo: 9 },
  { username: 'talia_r', playerName: 'Talia', starter: 'rogue', party: ['rogue'], rank: 1, level: 1, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 20, cyan: 2, purple: 0, summons: 0, verified: true, hasSave: true, onboarded: true, createdDaysAgo: 3, activeHoursAgo: 4 },
  { username: 'cedric_b', playerName: 'Cedric', starter: 'warden', party: ['warden'], rank: 1, level: 1, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 10, cyan: 0, purple: 0, summons: 0, verified: true, hasSave: true, onboarded: false, createdDaysAgo: 2, activeHoursAgo: 22 },
  { username: 'nora_vale', playerName: 'Nora', starter: 'wizard', party: ['wizard'], rank: 1, level: 1, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 0, cyan: 0, purple: 0, summons: 0, verified: true, hasSave: false, onboarded: false, createdDaysAgo: 2, activeHoursAgo: 28 },
  { username: 'dante_07', playerName: 'Dante', starter: 'warden', party: ['warden'], rank: 1, level: 1, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 0, cyan: 0, purple: 0, summons: 0, verified: false, hasSave: false, onboarded: false, createdDaysAgo: 1, activeHoursAgo: null },
  { username: 'iris_moon', playerName: 'Iris', starter: 'priest', party: ['priest'], rank: 1, level: 1, chapter: 1, crypt: 0, guildRank: 1, trophies: 0, marks: 0, cyan: 0, purple: 0, summons: 0, verified: false, hasSave: false, onboarded: false, createdDaysAgo: 0, activeHoursAgo: null },
];

export function buildDemoDataset(nowMs = Date.now()): {
  players: AdminPlayerRecord[];
  savesByUserId: Record<string, AdminPlayerFullSave>;
} {
  const players: AdminPlayerRecord[] = [];
  const savesByUserId: Record<string, AdminPlayerFullSave> = {};

  DEMO_SEEDS.forEach((seed, idx) => {
    const userId = `demo-user-${String(idx + 1).padStart(3, '0')}`;
    const createdMs = nowMs - seed.createdDaysAgo * DAY_MS - (idx * 37) * 60 * 1000;
    const lastActiveMs =
      seed.activeHoursAgo !== null ? Math.max(createdMs, nowMs - seed.activeHoursAgo * HOUR_MS) : null;
    const uid = String(104200 + idx * 731).slice(0, 6);

    const record: AdminPlayerRecord = {
      userId,
      email: `${seed.username}@lantern-demo.local`,
      username: seed.username,
      emailConfirmedAt: seed.verified ? new Date(createdMs + 5 * 60 * 1000).toISOString() : null,
      createdAt: new Date(createdMs).toISOString(),
      lastSignInAt: lastActiveMs ? new Date(lastActiveMs).toISOString() : null,
      termsVersion: '2026-12-13',
      termsAcceptedAt: new Date(createdMs).toISOString(),
      isAdmin: Boolean(seed.isAdmin),
      hasSave: seed.hasSave,
      saveUpdatedAt: seed.hasSave && lastActiveMs ? new Date(lastActiveMs).toISOString() : null,
      playerName: seed.hasSave ? seed.playerName : null,
      playerUid: seed.hasSave ? uid : null,
      onboarded: seed.onboarded,
      starterHeroId: seed.hasSave ? seed.starter : null,
      level: seed.level,
      xp: seed.level * 18,
      marks: seed.marks,
      adventurerRank: seed.rank,
      adventurerRankXp: seed.rank * 120,
      journalChapter: seed.chapter,
      cryptHighestCleared: seed.crypt,
      guildWarRank: seed.guildRank,
      guildWarTrophies: seed.trophies,
      claimedRunsCount: seed.crypt * 3,
      activeParty: seed.hasSave ? seed.party : [],
      materials: {
        cyanCrystal: seed.cyan,
        purpleCrystal: seed.purple,
      },
      gacha: {
        summons: seed.summons,
        shards: Math.floor(seed.summons * 1.4),
        pity: seed.summons % 10,
        skinPity: seed.summons % 15,
      },
    };

    players.push(record);

    if (seed.hasSave) {
      const troopProgress: Record<string, unknown> = {};
      for (const heroId of seed.party) {
        troopProgress[heroId] = {
          level: seed.level,
          xp: seed.level * 15,
          unspentPoints: seed.level % 3,
          unspentSkillPoints: seed.level % 2,
          attributes: {
            str: 5 + Math.floor(seed.level * 0.6),
            agi: 4 + Math.floor(seed.level * 0.4),
            vit: 5 + Math.floor(seed.level * 0.5),
            dex: 4 + Math.floor(seed.level * 0.4),
            int: 5 + Math.floor(seed.level * 0.5),
            luk: 3 + Math.floor(seed.level * 0.3),
          },
        };
      }

      savesByUserId[userId] = {
        userId,
        updatedAt: record.saveUpdatedAt,
        saveData: {
          version: 1,
          onboarded: seed.onboarded,
          starterHeroId: seed.starter,
          playerName: seed.playerName,
          playerUid: uid,
          level: seed.level,
          xp: record.xp,
          marks: seed.marks,
          adventurerRank: seed.rank,
          adventurerRankXp: record.adventurerRankXp,
          journalChapter: seed.chapter,
          cryptHighestCleared: seed.crypt,
          guildWarRank: seed.guildRank,
          guildWarTrophies: seed.trophies,
          activeParty: seed.party,
          materials: record.materials,
          gacha: record.gacha,
          troopProgress,
          equipped: Object.fromEntries(
            seed.party.map((heroId) => [
              heroId,
              {
                weapon: `${heroId}-blade-t${Math.min(4, Math.ceil(seed.rank / 2))}`,
                armor: `lantern-mail-t${Math.min(4, Math.ceil(seed.rank / 2))}`,
              },
            ]),
          ),
          visitedLocations: ['town', 'fields', ...(seed.chapter >= 3 ? ['steppe', 'mirewood'] : []), ...(seed.chapter >= 5 ? ['frostveil'] : [])],
          earnedTitles: seed.crypt >= 10 ? ['Crypt Conqueror', 'Lantern Bearer'] : ['Lantern Bearer'],
        },
      };
    }
  });

  return { players, savesByUserId };
}
