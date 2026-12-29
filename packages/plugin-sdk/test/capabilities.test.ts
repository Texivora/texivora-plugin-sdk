import type { StandardSchemaV1 } from '@standard-schema/spec';
import { describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  type Capability,
  createClient,
  definePlugin,
  defineServer,
  type ExecutionHost,
  SdkError,
} from '../src/index.js';

const note = z.object({ id: z.string(), title: z.string() });
const notes = definePlugin({
  type: 'feature',
  name: 'Notes',
  permissions: {
    read: { description: 'Read notes' },
    write: { description: 'Create notes' },
  },
  queries: {
    list: { permission: 'read', output: z.array(note) },
    get: {
      permission: 'read',
      input: z.object({ id: z.string() }),
      output: note,
    },
  },
  actions: {
    create: {
      permission: 'write',
      input: z.object({
        title: z
          .string()
          .min(1)
          .transform((title) => title.trim()),
      }),
      output: note,
    },
  },
});

function host(): ExecutionHost {
  return {
    context: {
      executionId: 'execution-1',
      actor: { id: 'user-1' },
      scope: { applicationId: 'app-1', installationId: 'installation-1' },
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
      { kind: 'action', name: 'create', permission: 'write' },
      runtime.context,
    );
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
      permissions: { write: { description: 'Run' } },
      actions: {
        run: {
          permission: 'write',
          input: asyncInput,
          output: z.string().transform(outputTransform),
        },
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
it('leaves out a permission that is undefined', () => {
  const plugin = definePlugin({
    type: 'feature',
    name: 'Notes',
    permissions: { read: undefined, write: { description: 'Write' } },
  });

  expect(plugin.describe().sections).toEqual([
    {
      type: 'facts',
      title: 'What it can do',
      items: [{ label: 'Can change', value: 'Write' }],
    },
  ]);
});

function typeContracts() {
  const queries: Record<string, Capability> = {};
  const listed = definePlugin({ type: 'feature', name: 'Lists', queries });
  // @ts-expect-error a defined plugin is frozen
  delete listed.queries['list'];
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
  definePlugin({
    type: 'feature',
    name: 'Bad',
    permissions: { read: { description: 'Read' } },
    queries: {
      list: {
        // @ts-expect-error unsupported permission
        permission: 'invalid',
        output: z.string(),
      },
    },
  });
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
    permissions: { read: { description: 'Read' } },
    queries: {
      length: {
        permission: 'read',
        input: z.string().transform((value) => value.length),
        output: z.string(),
      },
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
    },
  });

  return result;
}

void typeContracts;
