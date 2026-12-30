import { PublicPack } from '../../../skills/capture-writing-style/public.mjs';

// Short, invented scenes solely for testing the reading flow.
const scenes = [
  ['tram', 'conductor', 'tickets', 'bridge'],
  ['theatre', 'usher', 'programmes', 'stage'],
  ['market', 'florist', 'roses', 'fountain'],
  ['bakery', 'apprentice', 'loaves', 'oven'],
  ['station', 'porter', 'trunks', 'platform'],
  ['hospital', 'nurse', 'blankets', 'ward'],
  ['school', 'teacher', 'books', 'playground'],
  ['farm', 'shepherd', 'lambs', 'gate'],
  ['circus', 'clown', 'balloons', 'tent'],
  ['museum', 'curator', 'paintings', 'gallery'],
  ['docks', 'sailor', 'ropes', 'quay'],
  ['inn', 'cook', 'plates', 'fire'],
];
export const fixture = PublicPack.parse({
  schemaVersion: 1,
  packId: 'demo',
  revision: '1',
  model: 'Synthetic fixture',
  synthetic: true,
  methodNotes:
    'All three versions are scripted for interface testing. No human or model attribution is implied.',
  generatedAt: '2026-12-30T00:00:00Z',
  items: scenes.map(([place, person, things, spot], i) => ({
    itemId: 'i' + i,
    excerptId: 'demo-' + i,
    authorId: 'a' + (i % 3),
    authorName: 'Test voice ' + (1 + (i % 3)),
    workId: 'w' + i,
    title: 'At the ' + place,
    locator: 'Scene ' + (i + 1),
    edition: 'Demo',
    attribution: 'Invented for practice',
    rights: 'Synthetic fixture',
    approved: true,
    url: 'https://example.org/',
    original: [
      `By the time I reached the ${place}, the ${person} had counted the ${things} twice. There was one missing. I remember the trouble we had over that one.`,
      `It was nearly dark when we thought to look by the ${spot}. There, of course, it was.`,
    ],
    variants: {
      brief: {
        runId: 'b' + i,
        paragraphs: [
          `On my arrival at the ${place} I found the ${person} in some difficulty. Two counts of the ${things} had come up one short.`,
          `We searched until the light was nearly gone, and finally found the missing one by the ${spot}.`,
        ],
      },
      profile: {
        runId: 'p' + i,
        profileVersion: '1',
        paragraphs: [
          `The ${person} at the ${place} was one short. I came just too late to see the ${things} counted, a business already gone through twice.`,
          `We looked everywhere, or so we supposed, till dusk. We had forgotten the ${spot}, and there it was.`,
        ],
      },
    },
  })),
});
