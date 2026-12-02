// The 12 Nights: each one names its goal, its lanterns, its threats and its boss.
// Nights 4, 8 and 12 are boss nights. The title screen lists all twelve, and the
// night banner prints the goal when a night starts, so the content is visible on
// screen, not only in code.

export const NIGHTS = [
  { n: 1, name: 'First Light', goal: 'lanterns', goalText: 'Light 1 lantern', lanterns: ['amber'], flies: 10, wasps: 1, wisps: 0, wind: 0, boss: null },
  { n: 2, name: 'Two Flames', goal: 'lanterns', goalText: 'Light 2 lanterns', lanterns: ['amber', 'teal'], flies: 12, wasps: 2, wisps: 0, wind: 0, boss: null },
  { n: 3, name: 'Long Tail', goal: 'chain', goalText: 'Bank a chain of 8', lanterns: ['amber', 'teal', 'magenta'], flies: 14, wasps: 2, wisps: 1, wind: 0, boss: null, chainTarget: 8 },
  { n: 4, name: 'Gloom Heron', goal: 'boss', goalText: 'Drive off the GLOOM HERON — bank chains of 4+ at it', lanterns: ['amber', 'teal', 'magenta'], flies: 14, wasps: 2, wisps: 1, wind: 0, boss: 'heron' },
  { n: 5, name: 'Crosswind', goal: 'lanterns', goalText: 'Light all 3 lanterns', lanterns: ['amber', 'teal', 'magenta'], flies: 16, wasps: 3, wisps: 1, wind: 1, boss: null },
  { n: 6, name: 'Close Shave', goal: 'graze', goalText: 'Graze 5 wasps', lanterns: ['amber', 'teal', 'magenta'], flies: 16, wasps: 4, wisps: 1, wind: 1, boss: null, grazeTarget: 5 },
  { n: 7, name: 'Magenta Hour', goal: 'lanterns', goalText: 'Light all 3 lanterns', lanterns: ['amber', 'teal', 'magenta'], flies: 18, wasps: 4, wisps: 2, wind: 1, boss: null },
  { n: 8, name: 'Hollow Moth', goal: 'boss', goalText: 'Bank a chain while the HOLLOW MOTH glows', lanterns: ['amber', 'teal', 'magenta'], flies: 18, wasps: 3, wisps: 2, wind: 1, boss: 'hollow' },
  { n: 9, name: 'Three Lights', goal: 'lanterns', goalText: 'Light all 3 lanterns', lanterns: ['amber', 'teal', 'magenta'], flies: 20, wasps: 5, wisps: 2, wind: 2, boss: null },
  { n: 10, name: 'Wasp Weather', goal: 'chain', goalText: 'Bank a chain of 10', lanterns: ['amber', 'teal', 'magenta'], flies: 20, wasps: 6, wisps: 2, wind: 2, boss: null, chainTarget: 10 },
  { n: 11, name: 'Last Meadow', goal: 'graze', goalText: 'Graze 8 wasps', lanterns: ['amber', 'teal', 'magenta'], flies: 22, wasps: 6, wisps: 3, wind: 2, boss: null, grazeTarget: 8 },
  { n: 12, name: 'Storm Lantern', goal: 'boss', goalText: 'Light the STORM LANTERN — bank 3 chains of 6+', lanterns: ['amber', 'teal', 'magenta'], flies: 22, wasps: 5, wisps: 3, wind: 2, boss: 'storm' },
];

/** Boss roster, shown on the title screen and in the boss bar. */
export const BOSSES = [
  { night: 4, id: 'heron', name: 'GLOOM HERON', hp: 3, hint: 'Bank chains of 4+ while it hunts' },
  { night: 8, id: 'hollow', name: 'THE HOLLOW MOTH', hp: 3, hint: 'Bank a chain while it glows' },
  { night: 12, id: 'storm', name: 'STORM LANTERN', hp: 3, hint: 'Bank 3 chains of 6+ into it' },
];

/** Between-night upgrades: pick 1 of 3 cards. Each id is offered at most once per run. */
export const UPGRADES = [
  { id: 'wide', name: 'Wider Light', text: '+40% firefly join radius', apply: { joinMul: 1.4 } },
  { id: 'swift', name: 'Swift Wings', text: '+15% moth speed', apply: { speedMul: 1.15 } },
  { id: 'shield', name: 'Shield Bloom', text: 'One free wasp hit per night', apply: { shield: 1 } },
  { id: 'tail', name: 'Long Tail', text: '+4 max chain length', apply: { chainBonus: 4 } },
  { id: 'bright', name: 'Bright Bank', text: '+25% banked score', apply: { bankMul: 1.25 } },
  { id: 'second', name: 'Second Chance', text: '+1 life, up to 5', apply: { life: 1 } },
];

/** Lantern anchor points on the field (left, centre, right). */
export const LANTERN_SPOTS = [
  { x: 150, y: 600 },
  { x: 640, y: 620 },
  { x: 1130, y: 600 },
];
