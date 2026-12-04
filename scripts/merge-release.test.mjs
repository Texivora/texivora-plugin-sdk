import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeReleasePullRequest } from './merge-release.mjs';

function fixture() {
  const pull = {
    number: 42,
    state: 'open',
    draft: false,
    head: {
      ref: 'changeset-release/main',
      sha: 'tested-sha',
      repo: { full_name: 'Texivora/texivora-plugin-sdk' },
    },
    base: { ref: 'main' },
  };
  const context = {
    eventName: 'pull_request',
    repo: { owner: 'Texivora', repo: 'texivora-plugin-sdk' },
    payload: { pull_request: structuredClone(pull) },
  };
  const merges = [];
  const github = {
    rest: {
      pulls: {
        get: async () => ({ data: pull }),
        merge: async (request) => {
          merges.push(request);

          return { data: { merged: true } };
        },
      },
    },
  };

  return { github, context, pull, merges };
}

test('merges the release PR with the tested SHA as an atomic precondition', async () => {
  const setup = fixture();
  assert.equal(await mergeReleasePullRequest(setup), true);
  assert.deepEqual(setup.merges, [
    {
      owner: 'Texivora',
      repo: 'texivora-plugin-sdk',
      pull_number: 42,
      sha: 'tested-sha',
      merge_method: 'squash',
    },
  ]);
});

for (const change of [
  (setup) => {
    setup.context.eventName = 'push';
  },
  (setup) => {
    setup.context.payload.pull_request.head.ref = 'feat/feature';
  },
  (setup) => {
    setup.context.payload.pull_request.head.repo.full_name = 'other/fork';
  },
  (setup) => {
    setup.context.payload.pull_request.base.ref = 'develop';
  },
  (setup) => {
    setup.pull.head.sha = 'untested-sha';
  },
  (setup) => {
    setup.pull.state = 'closed';
  },
  (setup) => {
    setup.pull.draft = true;
  },
  (setup) => {
    setup.pull.head.ref = 'renamed';
  },
  (setup) => {
    setup.pull.base.ref = 'develop';
  },
]) {
  test(`skips ineligible release PR: ${change.toString()}`, async () => {
    const setup = fixture();
    change(setup);
    assert.equal(await mergeReleasePullRequest(setup), false);
    assert.deepEqual(setup.merges, []);
  });
}

test('reports a refused merge instead of claiming success', async () => {
  const setup = fixture();
  setup.github.rest.pulls.merge = async () => ({
    data: { merged: false, message: 'blocked' },
  });
  await assert.rejects(mergeReleasePullRequest(setup), /blocked/);
});
