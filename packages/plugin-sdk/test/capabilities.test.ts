import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  type Action,
  action,
  createClient,
  definePlugin,
  defineServer,
  type ExecutionHost,
  type Offer,
  type Query,
  query,
  SdkError,
} from '../src/index.js';

const note = z.object({ id: z.string(), title: z.string() });
const notes = definePlugin({
  type: 'feature',
  name: 'Notes',
  offers: {
    list: query({ label: 'See notes', output: z.array(note) }),
    create: action({
      label: 'Write notes',
      input: z.object({
        title: z
          .string()
          .min(1)
          .transform((title) => title.trim()),
      }),
      output: note,
    }),
  },
  queries: {
    get: query({
      label: 'Open a note',
      input: z.object({ id: z.string() }),
      output: note,
    }),
  },
  actions: { tidy: action({ label: 'Tidy up notes' }) },
});

function host(): ExecutionHost {
  return {
    context: {
      executionId: 'execution-1',
      actor: { id: 'user-1' },
      scope: {
        workspaceId: 'workspace-1',
        applicationId: 'app-1',
        installationId: 'installation-1',
      },
    },
    authorize: vi.fn(async () => true),
  };
}

function createNotes() {
  const records = new Map<string, { id: string; title: string }>();
  const server = defineServer(notes, {
    queries: {
      list: () => [...records.values()],
      get: (_ctx, input) =>
        records.get(input.id) ?? { id: input.id, title: 'Missing' },
    },
    actions: {
      create: (ctx, input) => {
        const value = {
          id: `${ctx.scope.installationId}-${records.size}`,
          title: input.title,
        };
        records.set(value.id, value);

        return value;
      },
      tidy: () => records.clear(),
    },
  });

  return server;
}

describe('capability execution', () => {
  it('uses one contract for typed queries/actions, schemas and trusted context', async () => {
    const runtime = host();
    const server = createNotes();
    const client = createClient(notes, (request) =>
      server.execute(request, runtime),
    );
    const created = await client.action('create', { title: '  Hello  ' });
    expect(created).toEqual({ id: 'installation-1-0', title: 'Hello' });
    expect(await client.query('get', { id: created.id })).toEqual(created);
    expect(await client.query('list')).toEqual([created]);
    expect(runtime.authorize).toHaveBeenCalledWith(
      { kind: 'action', name: 'create' },
      runtime.context,
    );
  });

  it('gives nothing back from an action without an output', async () => {
    const server = createNotes();
    const client = createClient(notes, (request) =>
      server.execute(request, host()),
    );
    await client.action('create', { title: 'Hello' });

    expect(await client.action('tidy')).toBeUndefined();
    expect(await client.query('list')).toEqual([]);
  });

  it('checks permission on every call and fails closed on denial or authorization failure', async () => {
    const runtime = host();
    const server = createNotes();
    await server.execute({ kind: 'query', name: 'list' }, runtime);
    runtime.authorize = vi.fn(async () => false);
    await expect(
      server.execute({ kind: 'query', name: 'list' }, runtime),
    ).rejects.toMatchObject({ code: 'permission_denied' });

    runtime.authorize = async () => {
      throw new Error('private session details');
    };

    await expect(
      server.execute({ kind: 'query', name: 'list' }, runtime),
    ).rejects.toMatchObject({ code: 'permission_denied' });
  });

  it('rejects unknown/prototype capabilities and malformed wire requests', async () => {
    const server = createNotes();

    for (const request of [null, {}, { kind: 'delete', name: 'list' }]) {
      await expect(server.execute(request, host())).rejects.toMatchObject({
        code: 'invalid_request',
      });
    }

    for (const name of ['toString', '__proto__', 'create']) {
      await expect(
        server.execute({ kind: 'query', name }, host()),
      ).rejects.toMatchObject({ code: 'unknown_capability' });
    }
  });

  it('rejects invalid inputs and unexpected input for no-input queries without mutating', async () => {
    const server = createNotes();
    await expect(
      server.execute(
        { kind: 'action', name: 'create', input: { title: 123 } },
        host(),
      ),
    ).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(
      server.execute(
        { kind: 'query', name: 'list', input: { id: 'injected' } },
        host(),
      ),
    ).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect(
      await server.execute({ kind: 'query', name: 'list' }, host()),
    ).toEqual([]);
  });

  it('rejects invalid handler outputs and never exposes schema issues or provider messages', async () => {
    const invalid = defineServer(notes, {
      queries: {
        list: () => [
          { id: 'bad', title: 123 } as unknown as z.infer<typeof note>,
        ],
        get: () => ({ id: '', title: '' }),
      },
      actions: {
        create: () => {
          throw new Error('private credential');
        },
        tidy: () => undefined,
      },
    });

    for (const request of [
      { kind: 'query', name: 'list' },
      { kind: 'action', name: 'create', input: { title: 'Hello' } },
    ]) {
      try {
        await invalid.execute(request, host());
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(SdkError);
        expect(String(error)).not.toContain('private');
        expect(Object.keys(error as object)).not.toContain('cause');
      }
    }
  });

  it('supports async schemas and executes each input/output transform exactly once', async () => {
    const inputTransform = vi.fn(async (value: string) => `${value}!`);
    const outputTransform = vi.fn((value: string) => `${value}?`);
    const asyncInput: StandardSchemaV1<string, string> = {
      '~standard': {
        version: 1,
        vendor: 'fixture',
        validate: async (value) =>
          typeof value === 'string'
            ? { value: await inputTransform(value) }
            : { issues: [{ message: 'Expected string' }] },
      },
    };
    const contract = definePlugin({
      type: 'feature',
      name: 'Transforms',
      actions: {
        run: action({
          label: 'Run',
          input: asyncInput,
          output: z.string().transform(outputTransform),
        }),
      },
    });
    const server = defineServer(contract, {
      queries: {},
      actions: { run: (_ctx, value) => value },
    });
    const client = createClient(contract, (request) =>
      server.execute(request, host()),
    );
    expect(await client.action('run', 'hello')).toBe('hello!?');
    expect(inputTransform).toHaveBeenCalledTimes(1);
    expect(outputTransform).toHaveBeenCalledTimes(1);
  });

  it('keeps to what a plugin declared when the server was made', async () => {
    const say = { kind: 'action' as const, label: 'Say', output: z.string() };
    const server = defineServer(
      { type: 'feature', name: 'Raw', actions: { say } },
      { queries: {}, actions: { say: () => 'hello' } },
    );
    Object.assign(say, { output: z.number() });

    expect(await server.execute({ kind: 'action', name: 'say' }, host())).toBe(
      'hello',
    );
  });

  it('rejects incomplete or extra handlers at runtime', () => {
    const server = createNotes();
    expect(() =>
      defineServer(notes, { queries: {}, actions: {} } as never),
    ).toThrow('exactly');
    expect(() =>
      defineServer({ type: 'feature', name: 'Empty' }, {
        queries: { unexpected: () => '' },
        actions: {},
      } as never),
    ).toThrow('exactly');
    expect(server).toBeDefined();
  });

  it('never derives actor or scope from request properties', async () => {
    const server = createNotes();
    const output = await server.execute(
      {
        kind: 'action',
        name: 'create',
        input: { title: 'Hello' },
        context: { scope: { installationId: 'sibling' } },
      },
      host(),
    );
    expect(output).toMatchObject({ id: 'installation-1-0' });
  });
});

// This function is compiled but never executed: inference and invalid author usage are part of the contract.
function typeContracts() {
  const queries: Record<string, Query> = {};
  const listed = definePlugin({ type: 'feature', name: 'Lists', queries });
  // @ts-expect-error a defined plugin is frozen
  delete listed.queries['list'];
  const actions: Record<string, Action> = {};
  const unknown = definePlugin({ type: 'feature', name: 'Any', actions });
  const anyClient = createClient(unknown, async () => 'hello');
  // @ts-expect-error it may give something back
  const nothing: Promise<undefined> = anyClient.action('say');
  void anyClient.action('say', 'something');
  defineServer(unknown, { queries: {}, actions: { say: () => 'hello' } });
  // One of several: the arguments have to be right for each of them.
  const several = definePlugin({
    type: 'feature',
    name: 'Several',
    actions: {
      sweep: action({ label: 'Sweep' }),
      status: action({ label: 'See how it is', output: z.string() }),
      rename: action({ label: 'Rename', input: z.string() }),
    },
  });
  const some = createClient(several, async () => undefined);
  const either = Math.random() > 0.5 ? 'sweep' : 'status';
  const other = Math.random() > 0.5 ? 'sweep' : 'rename';
  // @ts-expect-error one of them gives a text
  const lost: Promise<undefined> = some.action(either);
  const kept: Promise<string | undefined> = some.action(either);
  // @ts-expect-error one of them needs a text
  void some.action(other);
  // @ts-expect-error one of them takes nothing
  void some.action(other, 'Name');
  // Offers of which only the general type is known can hide an action.
  const offers: Record<string, Offer> = {};
  const wide = definePlugin({
    type: 'feature',
    name: 'Wide',
    offers,
    actions: {
      tidy: action({ label: 'Tidy up' }),
      rename: action({
        label: 'Rename',
        input: z.string(),
        output: z.string(),
      }),
    },
  });
  // @ts-expect-error it takes a text
  void createClient(wide, async () => 'hello').action('rename', 123);
  void createClient(wide, async () => 'hello').action('offered');
  void createClient(wide, async () => 'hello').action('tidy');
  defineServer(wide, {
    queries: {},
    actions: {
      tidy: () => undefined,
      rename: (_context, name) => name.trim(),
      offered: () => 'hello',
    },
  });
  defineServer(wide, {
    queries: {},
    actions: {
      tidy: () => undefined,
      // @ts-expect-error it gives a text
      rename: () => 123,
    },
  });
  // Any name can be used, and all of them are the same action.
  const renames: Record<string, typeof several.actions.rename> = {};
  const renaming = definePlugin({
    type: 'feature',
    name: 'Renaming',
    actions: renames,
  });
  defineServer(renaming, {
    queries: {},
    actions: { any: (_context, name) => void name.trim() },
  });
  defineServer(renaming, {
    queries: {},
    // @ts-expect-error it takes a text
    actions: { any: (_context, name: number) => void name },
  });
  // It may have schemas, and these are the ones it can have.
  const maybe: Action & { input?: z.ZodString; output?: z.ZodString } = {
    kind: 'action',
    label: 'Maybe',
  };
  const possible = definePlugin({
    type: 'feature',
    name: 'Possible',
    actions: { maybe },
  });
  const possibly = createClient(possible, async () => undefined);
  const text: Promise<string | undefined> = possibly.action('maybe', 'Name');
  void possibly.action('maybe');
  // @ts-expect-error it takes no number
  void possibly.action('maybe', 123);
  defineServer(possible, {
    queries: {},
    actions: { maybe: (_context, name) => name?.trim() ?? '' },
  });
  defineServer(possible, {
    queries: {},
    // @ts-expect-error it gives no number
    actions: { maybe: () => 123 },
  });
  // A query that is written out is not one of the other actions.
  const count = query({ label: 'Count', output: z.number() });
  const counting = definePlugin({
    type: 'feature',
    name: 'Counting',
    offers: { count } as Record<string, Offer> & { count: typeof count },
  });
  defineServer(counting, { queries: { count: () => 1 }, actions: {} });
  const server = createNotes();
  const client = createClient(notes, (request) =>
    server.execute(request, host()),
  );
  const result: Promise<{ id: string; title: string }> = client.action(
    'create',
    { title: 'Hello' },
  );
  // @ts-expect-error unknown capability
  client.query('missing');
  // @ts-expect-error actions are not queries
  client.query('create', { title: 'Hello' });
  // @ts-expect-error missing action input
  client.action('create');
  // @ts-expect-error incorrect input type
  client.action('create', { title: 123 });
  // @ts-expect-error no-input query does not accept arguments
  client.query('list', {});
  // @ts-expect-error it gives nothing back
  client.action('tidy').then((value) => value.id);
  // @ts-expect-error a query gives something back
  query({ label: 'See notes' });
  // @ts-expect-error a query has no such field
  query({ label: 'See notes', output: z.string(), permission: 'read' });
  // @ts-expect-error missing handlers
  defineServer(notes, { queries: {}, actions: {} });
  defineServer(
    { type: 'feature', name: 'Empty' },
    // @ts-expect-error no queries were declared
    { queries: { extra: () => '' }, actions: {} },
  );
  const transformed = definePlugin({
    type: 'feature',
    name: 'Lengths',
    queries: {
      length: query({
        label: 'Measure',
        input: z.string().transform((value) => value.length),
        output: z.string(),
      }),
    },
  });
  defineServer(transformed, {
    queries: { length: (_context, length) => length.toFixed(0) },
    actions: {},
  });
  defineServer(notes, {
    queries: { list: () => [], get: () => ({ id: '', title: '' }) },
    actions: {
      // @ts-expect-error invalid output
      create: () => 123,
      tidy: () => undefined,
    },
  });

  return [result, nothing, lost, kept, text];
}

void typeContracts;
