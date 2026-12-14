import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode, replyTo } from '../src/postcard.mjs';
import { starter, startingPoint, originalStarter, sourceCode, musicOnly, localDrafts, replyId } from '../src/drafts.mjs';
import { makePrint, musicFromPins } from '../src/melody.mjs';
import { arrange } from '../src/score.mjs';

const studioKey = 'inkchime.draft.1';
const replyKey = 'inkchime.reply.1';
const address = { to: 'June', from: 'Sam', message: 'A tune for you. 星星' };
const letter = { ...starter(0, 'en'), ...address };
function memory(entries = {}) {
  const values = new Map(Object.entries(entries));
  return {
    read: (key) => values.get(key) ?? null,
    write(key, value) {
      values.set(key, value);
      return true;
    },
  };
}

test('all starters reopen intact after a partial or complete erasure, in either language', () => {
  for (let index = 0; index < 4; index++) {
    const base = starter(index, 'en');
    for (const strokes of [base.strokes.slice(1), []]) {
      const erased = { ...base, strokes, bpm: 107, ...address };
      assert.equal(originalStarter(erased), index);
      assert.deepEqual(startingPoint(undefined, 'en', erased), base);
      assert.deepEqual(startingPoint(sourceCode(base), 'zh', erased), starter(index, 'zh'));
    }
  }
  assert.equal(originalStarter({ ...letter, strokes: [[[43, 45]]] }), -1);
  assert.equal(originalStarter(null), -1);
});

test('old gift details are removed on read while the drawing and original gift survive', () => {
  const unmodified = encode(letter);
  const store = memory({ [studioKey]: unmodified, language: 'zh', unrelated: 'safe' });
  const drafts = localDrafts(store);
  assert.deepEqual(drafts.studio, starter(0, 'en'));
  assert.deepEqual(decode(store.read(studioKey)), musicOnly(letter));
  assert.equal(store.read('language'), 'zh');
  assert.equal(store.read('unrelated'), 'safe');
  assert.deepEqual(decode(unmodified), letter);
  for (const [key, value] of Object.entries(address)) assert.equal(letter[key], value);
});

test('previous reply source and draft lose personal fields and still match the same letter', () => {
  const source = replyTo(letter);
  const reply = { ...source, ...address, strokes: [[[11, 35], [870, 155]]] };
  const store = memory({ [replyKey]: JSON.stringify({ source: encode(source), draft: encode(reply) }) });
  const drafts = localDrafts(store);
  const recovered = JSON.parse(store.read(replyKey));
  assert.equal(recovered.source, replyId(source));
  assert.equal(decode(recovered.source), null);
  assert.notEqual(recovered.source, replyId(replyTo({ ...letter, from: 'Jo' })));
  assert.deepEqual(decode(recovered.draft), musicOnly(reply));
  assert.deepEqual(drafts.reply.draft, musicOnly(reply));
  assert.deepEqual(localDrafts(store).reply, drafts.reply);
});

test('imports preserve their score and artwork without keeping letter fields', () => {
  const art = makePrint(musicFromPins(arrange(letter), letter.scale, letter.bpm), 'O', letter.scale);
  const imported = { ...letter, strokes: [], art };
  const code = sourceCode(imported);
  assert.equal(originalStarter(imported), -1);
  assert.deepEqual(startingPoint(code, 'en'), musicOnly(imported));
  assert.deepEqual(arrange(startingPoint(code, 'zh')), arrange(imported));
  const hand = { ...letter, strokes: [[[240, 16], [451, 113]]], title: 'Skyline' };
  assert.deepEqual(startingPoint(sourceCode(hand), 'en'), musicOnly(hand));
});

test('saving an addressed gift or reply never adds its names or note to the draft', () => {
  const store = memory();
  const drafts = localDrafts(store);
  assert.ok(drafts.save(letter));
  assert.deepEqual(decode(store.read(studioKey)), musicOnly(letter));
  const reply = { ...replyTo(letter), strokes: [[[4, 6]]], message: 'Private reply' };
  assert.ok(drafts.save(reply, replyId(replyTo(letter))));
  assert.deepEqual(localDrafts(store).reply.draft, musicOnly(reply));
  assert.deepEqual(decode(store.read(studioKey)), musicOnly(letter));
});

test('invalid or blocked storage leaves a playable original and in-memory recovery', () => {
  const store = memory({ [replyKey]: '{no', [studioKey]: 'broken' });
  const drafts = localDrafts(store);
  assert.equal(drafts.reply, null);
  assert.equal(drafts.studio, null);
  for (const source of [null, -1, 50, 'not a score', encode(replyTo(letter))]) {
    assert.deepEqual(startingPoint(source, 'en', drafts.studio), starter(0, 'en'));
  }
  const blocked = localDrafts({ read: () => null, write: () => false });
  assert.equal(blocked.save(letter), false);
  assert.deepEqual(blocked.studio, musicOnly(letter));
});
