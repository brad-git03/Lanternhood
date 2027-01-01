import type { DuelBuild, DuelEntrant, DuelFrame, DuelInput, DuelSettings, DuelSide } from '../sim/duel';

export const DUEL_SESSION_KEY = 'lantern-duel-session';
export const DUEL_API = '/api/duel';
export const DUEL_CODE = /^[A-F0-9]{10}$/;
export interface DuelListing {
  code: string;
  host: string;
  settings: DuelSettings;
}
export interface DuelLobby {
  code: string;
  settings: DuelSettings;
  seats: [DuelLobbySeat | null, DuelLobbySeat | null];
}
export interface DuelLobbySeat {
  name: string;
  ready: boolean;
  loading?: boolean;
  online: boolean;
}
export type DuelClientMessage =
  | { type: 'create'; name: string; settings: DuelSettings; password: string }
  | { type: 'join'; name: string; password: string }
  | { type: 'resume'; token: string }
  | { type: 'ready'; build: DuelBuild }
  | { type: 'loading'; active: boolean }
  | { type: 'unready' | 'start' | 'loaded' | 'ping' | 'leave' }
  | { type: 'input'; input: DuelInput };

export type DuelServerMessage =
  | { type: 'welcome'; side: DuelSide; token: string; lobby: DuelLobby }
  | { type: 'lobby'; lobby: DuelLobby }
  | { type: 'match'; entrants: [DuelEntrant, DuelEntrant]; seed: number }
  | { type: 'frame'; frame: DuelFrame }
  | { type: 'closed' | 'error'; message: string };
