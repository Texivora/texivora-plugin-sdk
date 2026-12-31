import { expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  type ActionContext,
  definePlugin,
  defineServer,
  type ExecutionHost,
  file,
  type PluginFiles,
  type QueryContext,
  withUploads,
} from '../src/index.js';

const context = {
  executionId: 'execution',
  actor: { id: 'user' },
  scope: { workspaceId: 'workspace', installationId: 'installation' },
};
const plugin = definePlugin({
  type: 'feature',
  name: 'Fonts',
  queries: { look: { label: 'See fonts', output: z.unknown() } },
  actions: { add: { label: 'Add a font', output: z.unknown() } },
});
const font = { bytes: new Uint8Array([1, 2, 3]), contentType: 'font/woff2' };
const id = '039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81';

/** Runs this as an action of a plugin, on a host that keeps files or not. */
function run(
  add: (context: ActionContext) => unknown,
  saveFile?: ExecutionHost['saveFile'],
) {
  return defineServer(plugin, {
    queries: { look: (context) => 'files' in context },
    actions: { add },
  }).execute(
    { kind: 'action', name: 'add' },
    { context, authorize: () => true, ...(saveFile && { saveFile }) },
  );
}

/** Runs this as a query of a plugin, on a host that has files or not. */
function ask(
  look: (context: QueryContext) => unknown,
  openFile?: ExecutionHost['openFile'],
) {
  return defineServer(plugin, {
    queries: { look },
    actions: { add: () => {} },
  }).execute(
    { kind: 'query', name: 'look' },
    { context, authorize: () => true, ...(openFile && { openFile }) },
  );
}

it('names a file by what is in it, and gives it to the host', async () => {
  const saveFile = vi.fn(async () => {});

  await expect(run(({ files }) => files.save(font), saveFile)).resolves.toBe(
    id,
  );
  expect(saveFile).toHaveBeenCalledExactlyOnceWith({ id, ...font }, context);
});

it.each([
  { ...font, bytes: new Uint8Array() },
  { ...font, contentType: 'text/html; charset=utf-8' },
])('never gives the host a file that is not right', async (file) => {
  const saveFile = vi.fn(async () => {});

  await expect(
    run(({ files }) => files.save(file), saveFile),
  ).rejects.toMatchObject({ step: 'running' });
  expect(saveFile).not.toHaveBeenCalled();
});

it('fails when the host keeps no files', async () => {
  await expect(run(({ files }) => files.save(font))).rejects.toMatchObject({
    step: 'running',
  });
});

it('keeps nothing once the action is done', async () => {
  const saveFile = vi.fn(async () => {});
  let kept: PluginFiles | undefined;
  await run(({ files }) => {
    kept = files;
  }, saveFile);

  await expect(kept?.save(font)).rejects.toThrow('has ended');
  expect(saveFile).not.toHaveBeenCalled();
});

it('lets a query read a file, and not keep one', async () => {
  const openFile = vi.fn(async () => ({
    contentType: font.contentType,
    size: 3,
    bytes: async () => font.bytes,
  }));

  await expect(
    ask(async ({ files }) => {
      const opened = await files.open(id);

      return [await opened?.bytes(), 'save' in files];
    }, openFile),
  ).resolves.toEqual([font.bytes, false]);
  expect(openFile).toHaveBeenCalledExactlyOnceWith(id, context);
});

it('never asks the host for something that is no file', async () => {
  const openFile = vi.fn(async () => undefined);

  await expect(
    ask(({ files }) => files.open('../other'), openFile),
  ).rejects.toMatchObject({ step: 'running' });
  expect(openFile).not.toHaveBeenCalled();
});

it('takes the id of a file, which a host puts where the file was', async () => {
  const input = z.strictObject({ name: z.string(), files: z.array(file()) });
  const given = { name: 'Lora', files: [new Blob(['a'])] };

  expect(input.safeParse(given).success).toBe(false);
  expect(input.parse(await withUploads(given, async () => id))).toEqual({
    name: 'Lora',
    files: [id],
  });
});
