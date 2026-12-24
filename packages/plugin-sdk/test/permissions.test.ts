import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  type Capability,
  definePlugin,
  InvalidPluginError,
  type Permission,
  permissionSchema,
} from '../src/index.js';

it('accepts only the fixed read and write permissions', () => {
  expect(permissionSchema.options).toEqual(['read', 'write']);

  for (const permission of ['read', 'write']) {
    expect(permissionSchema.parse(permission)).toBe(permission);
    expect(() =>
      definePlugin({
        type: 'feature',
        name: 'Valid',
        queries: { list: { permission, output: z.string() } },
      } as never),
    ).not.toThrow();
  }

  for (const permission of [
    'create',
    'admin',
    'toString',
    '',
    1,
    undefined,
    null,
  ]) {
    expect(permissionSchema.safeParse(permission).success).toBe(false);
    expect(() =>
      definePlugin({
        type: 'feature',
        name: 'Invalid',
        queries: { list: { permission, output: z.string() } },
      } as never),
    ).toThrow(InvalidPluginError);
  }
});

function typeContracts() {
  const read: Permission = 'read';
  const write: Capability = { permission: 'write', output: z.string() };
  // @ts-expect-error unsupported SDK permission
  const invalid: Capability = { permission: 'admin', output: z.string() };

  return [read, write, invalid];
}

void typeContracts;
