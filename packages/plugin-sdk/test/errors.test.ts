import { expect, it } from 'vite-plus/test';
import {
  AuthoredIdentityError,
  createOnboarding,
  definePlugin,
  InvalidOrderError,
  InvalidRequestError,
  SdkError,
  SetupFailedError,
} from '../src/index.js';

it('creates concrete native error classes with fixed definitions and safe serialization', () => {
  for (const error of [
    new InvalidRequestError(),
    new InvalidOrderError(),
    new SetupFailedError(),
  ]) {
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(SdkError);
    expect(error.context).toBeUndefined();
    expect(JSON.parse(JSON.stringify(error))).toEqual({
      name: error.name,
      code: error.code,
      message: error.message,
    });
    expect(Object.hasOwn(error, 'cause')).toBe(false);
  }

  expect(new InvalidRequestError()).toMatchObject({
    name: 'InvalidRequestError',
    code: 'invalid_request',
    family: 'capability',
  });
});

it('rejects constructor payloads and omits caller-supplied causes from JSON', () => {
  expect(() => new InvalidRequestError('private credential' as never)).toThrow(
    TypeError,
  );
  const cause = new Error('secret');
  const error = new SetupFailedError(undefined, { cause });
  expect(error.cause).toBe(cause);
  expect(JSON.stringify(error)).not.toContain('secret');
});

it('raises specific definition and onboarding failures at their boundaries', async () => {
  expect(() =>
    definePlugin({ name: 'Invalid', id: 'authored' } as never),
  ).toThrow(AuthoredIdentityError);
  const controller = createOnboarding(
    { type: 'feature', name: 'Empty' },
    {
      resolve: async () => ({}),
      submit: async () => {
        throw new Error('secret');
      },
    },
  );

  try {
    await controller.submit();
    expect.unreachable();
  } catch (error) {
    expect(error).toBeInstanceOf(SetupFailedError);
    expect(error).toMatchObject({ code: 'setup_failed' });
    expect(JSON.stringify(error)).not.toContain('secret');
  }

  controller.dispose();
});

function typeContracts() {
  // @ts-expect-error error identity belongs to the class definition
  new InvalidRequestError('setup_failed');
  // @ts-expect-error this error has no instance context
  new SetupFailedError({ token: 'secret' });
}

void typeContracts;
