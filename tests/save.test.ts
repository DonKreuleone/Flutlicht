// Tests des Spielstandsformats: Rundlauf, Beschädigung, Manipulation, Versionen, Migration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSampleDataset, createGame, advance, execute, serialize, deserialize, SaveError, SAVE_VERSION, validateGame, cloneGame, checksum } from '../src/engine';

const g = createGame(generateSampleDataset(), { name: 'Speichertest', managerName: 'Tester', club: 'GER003', active: ['GER'], difficulty: 1, seed: 5 });
advance(g);
for (let i = 0; i < 3; i++) { execute(g, 'GER003', { t: 'autoLineup' }); advance(g); }

test('Rundlauf erhält den vollständigen Zustand', () => {
  const text = serialize(g);
  const { game, meta, migratedFrom } = deserialize(text);
  assert.equal(JSON.stringify(game), JSON.stringify(g));
  assert.equal(meta.clubName, g.clubs['GER003'].name);
  assert.equal(migratedFrom, null);
  // Fortsetzung nach dem Laden liefert dasselbe wie ohne Speichern
  const a = cloneGame(g);
  advance(a);
  advance(game);
  assert.equal(JSON.stringify(a), JSON.stringify(game));
});

test('Abgeschnittene Datei wird als beschädigt erkannt', () => {
  const text = serialize(g);
  assert.throws(() => deserialize(text.slice(0, text.length / 2)), (e: any) => e instanceof SaveError && e.code === 'kaputt');
  assert.throws(() => deserialize(''), SaveError);
  assert.throws(() => deserialize('{"hallo":1}'.padEnd(40, ' ')), (e: any) => e.code === 'format');
});

test('Manipulierte Datei wird über die Prüfsumme erkannt', () => {
  const text = serialize(g);
  const env = JSON.parse(text);
  env.game.clubs.GER003.fin.bal += 100_000_000;
  assert.throws(() => deserialize(JSON.stringify(env)), (e: any) => e.code === 'pruefsumme');
});

test('Neuere Formatversion wird abgelehnt', () => {
  const env = JSON.parse(serialize(g));
  env.version = SAVE_VERSION + 1;
  assert.throws(() => deserialize(JSON.stringify(env)), (e: any) => e.code === 'version');
});

test('Alter Spielstand (Format 0) wird migriert', () => {
  const env = JSON.parse(serialize(g));
  delete env.game.talks;
  delete env.game.cmdCount;
  env.version = 0;
  env.checksum = checksum(JSON.stringify(env.game));
  const { game, migratedFrom } = deserialize(JSON.stringify(env));
  assert.equal(migratedFrom, 0);
  assert.deepEqual(game.talks, {});
  assert.equal(game.v, SAVE_VERSION);
});

test('Spielstand aus Format 1 bekommt die neue Wirtschaft', () => {
  const env = JSON.parse(serialize(g));
  const l1 = env.game.comps['GER-1'];
  l1.tv = 8_000_000;
  const c = env.game.clubs['GER003'];
  if (c.sponsor) c.sponsor.perSeason = 1_000_000;
  delete c.boards;
  delete c.boardOffers;
  env.version = 1;
  env.checksum = checksum(JSON.stringify(env.game));
  const { game, migratedFrom } = deserialize(JSON.stringify(env));
  assert.equal(migratedFrom, 1);
  assert.equal((game.comps['GER-1'] as any).tv, 19_200_000);
  if (game.clubs['GER003'].sponsor) assert.equal(game.clubs['GER003'].sponsor!.perSeason, 1_650_000);
  assert.ok(Array.isArray(game.clubs['GER003'].boards));
  assert.ok((game.clubs['GER003'].boardOffers ?? []).length > 0, 'Angebote für Bandenwerbung vorhanden');
  const ai = Object.values(game.clubs).find((x) => !x.human)!;
  assert.ok((ai.boards ?? []).length > 0, 'KI-Vereine haben Bandenwerbung');
});

test('Inkonsistente Inhalte werden abgelehnt', () => {
  const env = JSON.parse(serialize(g));
  env.game.players[Object.keys(env.game.players)[0]].club = 'gibt-es-nicht';
  env.checksum = checksum(JSON.stringify(env.game));
  assert.throws(() => deserialize(JSON.stringify(env)), (e: any) => e.code === 'inhalt');
  assert.deepEqual(validateGame(g), []);
});
