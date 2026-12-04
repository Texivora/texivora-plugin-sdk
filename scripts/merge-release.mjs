/** Merge only the same-repository Changesets PR at the commit that passed CI. */
export async function mergeReleasePullRequest({ github, context }) {
  const tested = context.payload.pull_request;
  const repository = `${context.repo.owner}/${context.repo.repo}`;

  if (
    context.eventName !== 'pull_request' ||
    tested?.head?.repo?.full_name !== repository ||
    tested.head.ref !== 'changeset-release/main' ||
    tested.base.ref !== 'main'
  ) {
    return false;
  }

  const { data: current } = await github.rest.pulls.get({
    ...context.repo,
    pull_number: tested.number,
  });

  if (
    current.state !== 'open' ||
    current.draft ||
    current.head.sha !== tested.head.sha ||
    current.head.ref !== tested.head.ref ||
    current.head.repo?.full_name !== repository ||
    current.base.ref !== 'main'
  ) {
    return false;
  }

  const { data } = await github.rest.pulls.merge({
    ...context.repo,
    pull_number: tested.number,
    sha: tested.head.sha,
    merge_method: 'squash',
  });

  if (!data.merged) {
    throw new Error(`Release PR was not merged: ${data.message}`);
  }

  return true;
}
