import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  createClient,
  definePlugin,
  defineServer,
  type ExecutionHost,
  isPluginError,
  PermissionDeniedError,
  type PluginError,
  pluginErrorFrom,
} from '../src/index.js';

const notes = definePlugin({
  type: 'feature',
  name: 'Team notes',
  queries: { list: { label: 'See notes', output: z.array(z.string()) } },
  actions: {
    create: {
      label: 'Write notes',
      input: z.strictObject({ text: z.string() }),
      output: z.string(),
    },
  },
  placeholders: {
    menu: { label: 'Menu', accepts: z.strictObject({ label: z.string() }) },
  },
});

const host: ExecutionHost = {
  context: {
    executionId: 'execution',
    actor: { id: 'user' },
    scope: { workspaceId: 'workspace', installationId: 'installation' },
  },
  authorize: () => true,
};

/** What `create` fails with when its function does this. */
async function failureOf(
  create: () => string,
  input: unknown = { text: 'Hello' },
  authorize: ExecutionHost['authorize'] = () => true,
): Promise<PluginError> {
  const server = defineServer(notes, {
    queries: { list: () => [] },
    actions: { create },
  });

  return server
    .execute({ kind: 'action', name: 'create', input }, { ...host, authorize })
    .then(
      () => expect.unreachable(),
      (error) => error,
    );
}

function throws(error: Error) {
  return () => {
    throw error;
  };
}

it('says which part failed, and at what', async () => {
  const secret = new Error('secret');

  for (const [failure, step, code, message] of [
    [
      failureOf(() => '', { text: 7 }),
      'input',
      'invalid_input',
      'failed while checking its input (text)',
    ],
    [
      failureOf(
        () => '',
        undefined,
        () => false,
      ),
      'permission',
      'permission_denied',
      'is not allowed',
    ],
    [
      failureOf(throws(new PermissionDeniedError())),
      'permission',
      'permission_denied',
      'is not allowed',
    ],
    [
      failureOf(throws(secret)),
      'running',
      'execution_failed',
      'failed while running',
    ],
    [
      failureOf(() => 7 as never),
      'output',
      'invalid_output',
      'failed while checking its output',
    ],
  ] as const) {
    const error = await failure;

    expect(error).toBeInstanceOf(notes.errors.create);
    expect(error).toBeInstanceOf(notes.Error);
    expect(error).not.toBeInstanceOf(notes.errors.list);
    expect(error).toMatchObject({
      name: 'TeamNotesCreateError',
      message: `Team notes \u203a create ${message}`,
      plugin: 'Team notes',
      kind: 'action',
      part: 'create',
      step,
      code,
    });
  }

  expect((await failureOf(throws(secret))).cause).toBe(secret);
});

it('brings the reason of its author to a browser, and never the cause', async () => {
  const text = 'A note can have 500 characters.';
  const cause = new Error('secret');
  const failure = await failureOf(
    throws(new notes.errors.create(text, { cause })),
  );
  const client = createClient(notes, async () => {
    throw JSON.parse(JSON.stringify(failure));
  });
  const received = await client
    .action('create', { text: '' })
    .catch((error) => error);

  expect(received).toBeInstanceOf(notes.errors.create);
  expect(received).toMatchObject({ step: 'running', reason: text });
  expect(received.message).toBe(
    `Team notes \u203a create failed while running: ${text}`,
  );
  expect(received.cause).toBeUndefined();
  expect(JSON.stringify(failure)).not.toContain('secret');

  // One that a function shares with others is still about this call.
  expect(await failureOf(throws(new notes.errors.list(text)))).toMatchObject({
    part: 'create',
    reason: text,
  });
});

it('knows the errors of its own plugin', () => {
  const drafts = definePlugin({
    type: 'feature',
    name: 'Team notes',
    actions: { create: { label: 'Write' } },
  });
  const error = new notes.errors.create('Too long.');

  expect(notes.isError(error)).toBe(true);
  // It has the same names, and is another plugin.
  expect(drafts.isError(error)).toBe(false);
  expect(pluginErrorFrom(drafts, 'create', error)).toBeInstanceOf(
    drafts.errors.create,
  );
  expect(notes.isError(new Error('Too long.'))).toBe(false);
  expect(notes.isError(undefined)).toBe(false);
});

it('says when there was no answer', async () => {
  const cause = new TypeError('Failed to fetch');
  const client = createClient(notes, () => Promise.reject(cause));
  const error = await client.query('list').catch((error) => error);

  expect(isPluginError(error)).toBe(true);
  expect(error).toMatchObject({ part: 'list', step: 'connection', cause });
});

it('never says a name that it refused', () => {
  const name = 'secret'.repeat(20);

  try {
    definePlugin({ type: 'feature', name });
    expect.unreachable();
  } catch (error) {
    expect(error).toMatchObject({ message: 'Invalid plugin property: name' });
  }
});

it('says which placeholder refused what', () => {
  try {
    definePlugin({
      type: 'feature',
      name: 'Drafts',
      uses: { notes },
      contributes: ({ notes }) => [
        notes.menu.add({ key: 'drafts', label: 7 as never }),
      ],
    });
    expect.unreachable();
  } catch (error) {
    expect(error).toMatchObject({
      message: 'Invalid plugin property: contributes.0.value.label of Drafts',
      cause: {
        name: 'TeamNotesMenuError',
        message:
          'Team notes \u203a menu does not accept what it got (drafts.label) from Drafts',
      },
    });
  }
});

function typeContracts(error: unknown) {
  if (notes.isError(error)) {
    error.part satisfies 'list' | 'create' | 'menu';
    // @ts-expect-error it has no such part
    void (error.part === 'remove');
  }

  // @ts-expect-error it has no such part
  new notes.errors.remove('Gone');
  // @ts-expect-error a reason is a text
  new notes.errors.create({ step: 'input' });
}

void typeContracts;
