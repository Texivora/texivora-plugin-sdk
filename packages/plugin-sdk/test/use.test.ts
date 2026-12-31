import { expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  type ActionContext,
  definePlugin,
  defineServer,
  type ExecutionHost,
  file,
  type QueryContext,
} from '../src/index.js';

const context = {
  executionId: 'execution',
  actor: { id: 'user' },
  scope: { workspaceId: 'workspace', installationId: 'installation' },
};
const id = 'a'.repeat(64);
const documents = definePlugin({
  type: 'feature',
  name: 'Documents',
  queries: {
    size: { label: 'See its size', output: z.number() },
    secret: { label: 'Look inside', output: z.string(), internal: true },
  },
  actions: {
    replace: {
      label: 'Replace a document',
      input: z.strictObject({ content: file() }),
      output: z.string(),
    },
    open: { label: 'Open a document', browser: true },
  },
});
const other = definePlugin({
  type: 'feature',
  name: 'Other',
  queries: { any: { label: 'See it', output: z.unknown() } },
});
const printer = definePlugin({
  type: 'feature',
  name: 'Printer',
  uses: { documents },
  queries: { look: { label: 'Look', output: z.unknown() } },
  actions: { print: { label: 'Print', output: z.unknown() } },
});
const documentsServer = defineServer(documents, {
  queries: { size: () => 3, secret: () => 'no' },
  actions: {
    replace: (_context, { content }) => {
      if (content !== id) {
        throw new documents.errors.replace('This is no document.');
      }

      return content;
    },
  },
});

/** A host that lets the person use the other plugin, or not. */
function hostWith(canUse = true): ExecutionHost {
  return {
    context,
    authorize: () => true,
    usePlugin: (_plugin, request, given) =>
      documentsServer.execute(request, {
        context: given,
        authorize: () => canUse,
      }),
    giveFile: vi.fn(async (_plugin, { file }) =>
      (await file.text()) === 'good' ? id : 'b'.repeat(64),
    ),
    openFileOf: async () => ({
      contentType: 'text/plain',
      size: 4,
      bytes: async () => new TextEncoder().encode('text'),
    }),
  };
}

function serve(handlers: {
  look?: (context: QueryContext) => unknown;
  print?: (context: ActionContext) => unknown;
}) {
  return defineServer(printer, {
    queries: { look: handlers.look ?? (() => null) },
    actions: { print: handlers.print ?? (() => null) },
  });
}

function print(
  handler: (context: ActionContext) => unknown,
  host = hostWith(),
) {
  return serve({ print: handler }).execute(
    { kind: 'action', name: 'print' },
    host,
  );
}

it('uses another plugin, and gives it a file', async () => {
  const host = hostWith();

  await expect(
    print(async ({ use }) => {
      const { query, action, openFile } = use(documents);

      return [
        await query('size'),
        await action('replace', { content: new Blob(['good']) }),
        (await openFile(id))?.size,
      ];
    }, host),
  ).resolves.toEqual([3, id, 4]);
  expect(host.giveFile).toHaveBeenCalledExactlyOnceWith(
    documents,
    { kind: 'action', name: 'replace', file: expect.any(Blob) },
    context,
  );
});

it('says why the other plugin refused it', async () => {
  await expect(
    print(({ use }) =>
      use(documents).action('replace', { content: new Blob(['bad']) }),
    ),
  ).rejects.toMatchObject({
    plugin: 'Printer',
    part: 'print',
    reason: 'This is no document.',
  });
});

it('keeps the reason of an error that did not come from `use`', async () => {
  await expect(
    print(() => {
      throw new documents.errors.replace('Not for people.');
    }),
  ).rejects.not.toHaveProperty('reason', 'Not for people.');
});

it('is refused when the person can not use the other plugin', async () => {
  await expect(
    print(({ use }) => use(documents).query('size'), hostWith(false)),
  ).rejects.toMatchObject({ part: 'print', code: 'permission_denied' });
});

it('uses nothing that is internal or not in its uses', async () => {
  const usePlugin = vi.fn(async () => 'secret');
  const host = { ...hostWith(), usePlugin };

  for (const wrong of [
    // @ts-expect-error: It is internal.
    ({ use }: ActionContext) => use(documents).query('secret'),
    // @ts-expect-error: It only does something in a browser.
    ({ use }: ActionContext) => use(documents).action('open'),
    ({ use }: ActionContext) => use(other).query('any'),
  ]) {
    await expect(print(wrong, host)).rejects.toMatchObject({ step: 'running' });
  }

  expect(usePlugin).not.toHaveBeenCalled();
});

it('gives a query no actions, and nothing once it is done', async () => {
  let kept: QueryContext['use'] | undefined;
  const server = serve({
    look: ({ use }) => {
      kept = use;

      return 'action' in use(documents);
    },
  });

  await expect(
    server.execute({ kind: 'query', name: 'look' }, hostWith()),
  ).resolves.toBe(false);
  expect(() => kept?.(documents)).toThrow('has ended');
});
