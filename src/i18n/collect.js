// Collectibles are saved as language-neutral keys and named in the active language when shown:
//   item:<missionId> · souvenir:<gov> · badge:<gov>
import { ALL_MISSIONS, MISSION_BY_ID } from '../data/missions.js';
import { MONUMENTS } from '../data/monuments.js';
import { GOV_BY_ID } from '../data/governorates.js';
import { L, withLang } from './core.js';

export function collectibleName(key) {
  const [kind, id] = String(key).split(':');
  if (kind === 'item' && MISSION_BY_ID[id]) return MISSION_BY_ID[id].reward.item;
  if (kind === 'souvenir' && MONUMENTS[id]) return MONUMENTS[id].souvenir;
  if (kind === 'badge' && MONUMENTS[id]) return L(`Badge: ${MONUMENTS[id].name} of ${GOV_BY_ID[id].name}`, `وسام ${MONUMENTS[id].name} في ${GOV_BY_ID[id].name}`);
  return key; // unknown legacy entry
}
export const isBadge = (key) => String(key).startsWith('badge:');

// Older saves stored English display strings: map them to keys once.
export function migrateCollectibles(list) {
  if (!Array.isArray(list) || list.every((k) => /^(item|souvenir|badge):/.test(k))) return list;
  const byName = new Map();
  withLang('en', () => {
    ALL_MISSIONS.forEach((m) => { if (m.reward.item) byName.set(m.reward.item, `item:${m.id}`); });
    Object.entries(MONUMENTS).forEach(([gov, m]) => {
      byName.set(m.souvenir, `souvenir:${gov}`);
      byName.set(`Badge: ${m.specialty} of ${GOV_BY_ID[gov].en}`, `badge:${gov}`);
    });
  });
  return [...new Set(list.map((k) => byName.get(k) || k))];
}
