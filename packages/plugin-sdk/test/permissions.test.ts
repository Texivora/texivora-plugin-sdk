import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { definePlugin, InvalidPropertyError } from '../src/index.js';

it('rejects invalid permission properties through the public definition boundary', () => {
  for (const permission of ['missing', 'toString', '', 1, undefined, null]) {
    expect(() =>
      definePlugin({
        name: 'Invalid',
        permissions: { read: { description: 'Read' } },
        queries: { list: { permission, output: z.string() } },
      } as never),
    ).toThrow(InvalidPropertyError);
  }
});

it('accepts declared permissions and preserves their inferred literal types', () => {
  const plugin = definePlugin({
    name: 'Valid',
    permissions: { read: { description: 'Read' } },
    queries: { list: { permission: 'read', output: z.string() } },
  });
  const permission: 'read' = plugin.queries.list.permission;
  expect(permission).toBe('read');
});
