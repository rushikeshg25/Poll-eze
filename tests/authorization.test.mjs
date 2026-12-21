import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

async function route(path, userId, prisma) {
  const module = new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(new URL(path, import.meta.url), 'utf8')));
  const mocks = { 'next/cache': {revalidatePath: () => {}}, 'next/navigation': {redirect: () => {throw Error('redirect')}},  'next/server': { NextResponse: Response }, '@clerk/nextjs/server': { auth: () => ({ userId }) }, '@/lib/db': { prisma } };
  const shared = new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(new URL('../lib/pollMutations.ts', import.meta.url), 'utf8')));
  const link = name => name === '@/lib/pollMutations' ? shared : new vm.SyntheticModule(Object.keys(mocks[name]), function () {
    for (const [key, value] of Object.entries(mocks[name])) this.setExport(key, value);
  });
  await module.link(link);
  await module.evaluate();
  return module.namespace.POST ?? module.namespace;
}
const request = body => new Request('https://example.test/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

for (const owner of [false, true]) {
  test(`delete poll: ${owner ? 'owner succeeds' : 'other user cannot delete options or poll'}`, async () => {
    const writes = [];
    const tx = {
      poll: { findFirst: async ({where}) => owner && where.user?.externalId === 'actor' ? { id: 'poll' } : null,
        delete: async () => writes.push('poll') },
      option: { deleteMany: async () => writes.push('options') },
      vote: { deleteMany: async () => writes.push('votes') },
    };
    const prisma = { ...tx, $transaction: async fn => fn(tx) };
    const post = await route('../app/api/poll/delete-poll/route.ts', 'actor', prisma);
    const response = await post(request({ pollId: 'poll' }));
    assert.equal(response.status, owner ? 200 : 404);
    assert.deepEqual(writes, owner ? ['votes','options','poll'] : []);
  });
}
test('delete requires authentication and a poll id before database access', async () => {
  let post = await route('../app/api/poll/delete-poll/route.ts', null, {});
  assert.equal((await post(request({ pollId: 'poll' }))).status, 401);
  post = await route('../app/api/poll/delete-poll/route.ts', 'actor', {});
  assert.equal((await post(request({}))).status, 400);
});

test('authorized vote uses session identity and validates option membership', async () => {
  let recorded;
  const tx = {
    option: { findFirst: async ({where}) => where.id === 'option' && where.PollId === 'poll' ? { id: 'option', PollId: 'poll', poll: { created: new Date(), Duration: 1 } } : null,
      update: async () => ({}), updateMany: async () => ({count: 1}) },
    poll: { update: async () => ({ options: [] }) },
    vote: { create: async ({data}) => { recorded = data; }, findFirst: async () => null },
  };
  const post = await route('../app/api/poll/vote-poll/authorized/route.ts', 'actor', {...tx, $transaction: async fn => fn(tx)});
  assert.equal((await post(request({ optionId: 'option', pollId: 'poll', userId: 'victim' }))).status, 200);
  assert.equal(recorded.userId, 'actor');
  recorded = undefined;
  assert.equal((await post(request({ optionId: 'option', pollId: 'other' }))).status, 404);
  assert.equal(recorded, undefined);
});

test('server actions reject reset and deletion by another account before writes', async () => {
  const tx = { poll: { findFirst: async () => null } };
  const db = { $transaction: async fn => fn(tx) };
  const {resetPoll} = await route('../actions/ResetPoll.ts', 'other', db);
  const {DeletePollAction} = await route('../actions/DeletePoll.ts', 'other', db);
  await assert.rejects(resetPoll('poll'), /rejected/);
  await assert.rejects(DeletePollAction({pollId:'poll'}), /rejected/);
});

test('duplicate authenticated vote changes no counters', async () => {
  const tx = {option: {findFirst: async () => ({PollId:'poll', poll: {created: new Date(), Duration: 1}})}, vote:{findFirst:async () => ({})}};
  const {AuthVote} = await route('../actions/vote/AuthVote.ts', 'actor', {$transaction: async fn => fn(tx)});
  await assert.rejects(AuthVote({optionId:'a',pollId:'poll'}), /rejected/);
});

test('list and count both use the signed-in account and the same search', async () => {
  const queries = [];
  const {getPolls} = await route('../actions/GetPoll.ts', 'actor', {poll:{
    findMany: async q => { queries.push(q.where); return []; },
    count: async q => { queries.push(q.where); return 0; },
  }});
  await getPolls({userId:'other',search:'example'});
  assert.equal(queries[0].user.externalId, 'actor');
  assert.deepEqual(queries[0], queries[1]);
});

test('create includes all options in the same write and ignores supplied votes and owner', async () => {
  let data;
  const db = {
    user: { findUnique: async ({where}) => where },
    poll: { create: async query => { data = query.data; return {id: 'poll'}; } },
  };
  const {createPoll} = await route('../actions/CreatePoll.ts', 'actor', db);
  const poll = {UserId:'other', title:'Question', Duration:1, Options:[{title:'Yes', votes:7},{title:'No'}]};
  assert.equal((await createPoll({poll})).id, 'poll');
  assert.equal(data.user.connect.externalId, 'actor');
  assert.deepEqual(data.options.create, [
    {title:'Yes', votes:0, totalVotes:0}, {title:'No', votes:0, totalVotes:0},
  ]);
  db.poll.create = async () => { throw Error('write failed'); };
  const post = await route('../app/api/poll/create-poll/route.ts', 'actor', db);
  assert.equal((await post(request({poll}))).status, 500);
});

for (const mode of ['authorized', 'publicuser']) {
  test(`closed polls reject ${mode} votes before any write`, async () => {
    const tx = { option: { findFirst: async () => ({
      PollId: 'poll', poll: { created: new Date(Date.now() - 3_600_000), Duration: 1 },
    }) } };
    const post = await route(`../app/api/poll/vote-poll/${mode}/route.ts`, mode === 'authorized' ? 'actor' : null, {
      $transaction: async fn => fn(tx),
    });
    assert.equal((await post(request({optionId: 'option', pollId: 'poll'}))).status, 409);
  });
}
