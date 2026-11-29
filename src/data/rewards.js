// Unlockable paints, wheels and achievements.
export const PAINTS = [
  { id: 'carthage-red', name: 'Carthage Red', color: '#c8001a', metal: 0.6, rough: 0.22, unlock: 0 },
  { id: 'jasmine-white', name: 'Jasmine White', color: '#f2efe8', metal: 0.3, rough: 0.25, unlock: 0 },
  { id: 'obsidian', name: 'Medina Night', color: '#121318', metal: 0.7, rough: 0.2, unlock: 0 },
  { id: 'sidi-blue', name: 'Sidi Bou Said Blue', color: '#1d5fa8', metal: 0.55, rough: 0.2, unlock: 5 },
  { id: 'sahara-sand', name: 'Sahara Sand', color: '#d8b27a', metal: 0.45, rough: 0.3, unlock: 15 },
  { id: 'olive-sfax', name: 'Sfax Olive', color: '#55613a', metal: 0.5, rough: 0.3, unlock: 30 },
  { id: 'tozeur-ochre', name: 'Tozeur Ochre', color: '#b8692f', metal: 0.5, rough: 0.28, unlock: 50 },
  { id: 'kairouan-green', name: 'Kairouan Green', color: '#1f6b4f', metal: 0.6, rough: 0.2, unlock: 80 },
  { id: 'hammamet-teal', name: 'Hammamet Lagoon', color: '#1a9aa0', metal: 0.6, rough: 0.18, unlock: 120 },
  { id: 'eljem-stone', name: 'El Jem Stone', color: '#a89a82', metal: 0.25, rough: 0.45, unlock: 170 },
  { id: 'punic-purple', name: 'Tyrian Purple', color: '#5b1d5e', metal: 0.7, rough: 0.18, unlock: 240 },
  { id: 'carthago-gold', name: 'Carthago Gold', color: '#c9a03c', metal: 0.95, rough: 0.16, unlock: 320 },
  { id: 'chrome', name: 'Mirage Chrome', color: '#d9dde3', metal: 1.0, rough: 0.06, unlock: 480 },
];

export const RIMS = [
  { id: 'black', name: 'Gloss Black', color: '#16171b', unlock: 0 },
  { id: 'silver', name: 'Forged Silver', color: '#c9ccd2', unlock: 0 },
  { id: 'gold', name: 'Punic Gold', color: '#caa24a', unlock: 25 },
  { id: 'red', name: 'Crescent Red', color: '#e70013', unlock: 60 },
];

export const LEVELS = (xp) => {
  // smooth curve: level n needs 120 * n^1.4 xp
  let lvl = 1, need = 120;
  let rem = xp;
  while (rem >= need) { rem -= need; lvl++; need = Math.round(120 * Math.pow(lvl, 1.4)); }
  return { level: lvl, into: rem, need };
};

// Achievements are evaluated from the saved progress snapshot.
export const ACHIEVEMENTS = [
  { id: 'first', name: 'Marhba!', desc: 'Complete your first mission', test: (s) => s.done >= 1 },
  { id: 'ten', name: 'Road Tripper', desc: 'Complete 10 missions', test: (s) => s.done >= 10 },
  { id: 'fifty', name: 'Tunisia Explorer', desc: 'Complete 50 missions', test: (s) => s.done >= 50 },
  { id: 'hundred', name: 'Centurion of Carthage', desc: 'Complete 100 missions', test: (s) => s.done >= 100 },
  { id: 'twofifty', name: 'Hannibal\'s March', desc: 'Complete 250 missions', test: (s) => s.done >= 250 },
  { id: 'all', name: 'Son of Carthage', desc: 'Complete all 480 missions', test: (s) => s.done >= 480 },
  { id: 'gov', name: 'Local Hero', desc: 'Complete all 20 missions of one governorate', test: (s) => s.fullGovs >= 1 },
  { id: 'gov6', name: 'Regional Legend', desc: 'Complete every mission in 6 governorates', test: (s) => s.fullGovs >= 6 },
  { id: 'visit12', name: 'Half the Map', desc: 'Discover 12 governorates', test: (s) => s.discovered >= 12 },
  { id: 'visit24', name: 'From Bizerte to Borj el Khadra', desc: 'Discover all 24 governorates', test: (s) => s.discovered >= 24 },
  { id: 'speed200', name: 'Sirocco', desc: 'Reach 200 km/h', test: (s) => s.topSpeed >= 200 },
  { id: 'speed280', name: 'Desert Lightning', desc: 'Reach 280 km/h', test: (s) => s.topSpeed >= 280 },
  { id: 'stars30', name: 'Star Collector', desc: 'Earn 30 stars', test: (s) => s.stars >= 30 },
  { id: 'three', name: 'Flawless', desc: 'Earn 3 stars on 10 missions', test: (s) => s.threeStars >= 10 },
  { id: 'quiz', name: 'Scholar of Zitouna', desc: 'Answer 10 cultural questions correctly', test: (s) => s.quizRight >= 10 },
  { id: 'hidden', name: 'Treasure Hunter', desc: 'Complete 10 hidden-object missions', test: (s) => s.byCat.hidden >= 10 },
  { id: 'courier', name: 'Harissa Express', desc: 'Complete 10 deliveries', test: (s) => s.byCat.delivery >= 10 },
  { id: 'racer', name: 'Rally of Tunisia', desc: 'Complete 10 races or time trials', test: (s) => s.byCat.race + s.byCat.trial >= 10 },
  { id: 'km', name: 'Hundred Kilometres', desc: 'Drive 100 km in total', test: (s) => s.km >= 100 },
  { id: 'rich', name: 'Golden Dinar', desc: 'Earn 25,000 dinars', test: (s) => s.coinsEarned >= 25000 },
  { id: 'mon1', name: 'Gateway Explorer', desc: 'Complete your first entrance-monument quest', test: (s) => s.monuments >= 1 },
  { id: 'mon12', name: 'Heritage Trail', desc: 'Complete 12 entrance-monument quests', test: (s) => s.monuments >= 12 },
  { id: 'mon24', name: 'Twenty-Four Gates', desc: 'Complete the monument quest of every governorate', test: (s) => s.monuments >= 24 },
  { id: 'souv24', name: 'Souvenir Collector', desc: 'Collect all 24 regional souvenirs', test: (s) => s.souvenirs >= 24 },
  { id: 'photo10', name: 'Photographer', desc: 'Take 10 photos of monuments', test: (s) => s.photos >= 10 },
];
