import { expect, it } from 'vite-plus/test';
import {
  CapabilityError,
  createOnboarding,
  DefinitionError,
  definePlugin,
  OnboardingError,
  SdkError,
} from '../src/index.js';

it('creates native errors in one SDK family with safe serialization', () => {
  for (const error of [
    new CapabilityError('invalid_input'),
    new DefinitionError('invalid_order'),
    new OnboardingError('setup_failed'),
  ]) {
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(SdkError);
    expect(error.context).toEqual({ code: error.code });
    expect(JSON.parse(JSON.stringify(error))).toEqual({
      name: error.name,
      code: error.code,
      message: error.message,
    });
    expect(Object.hasOwn(error, 'cause')).toBe(false);
  }
});

it('rejects unsafe constructor codes rather than retaining arbitrary data', () => {
  expect(() => new CapabilityError('private credential' as never)).toThrow(
    'Invalid SDK error code',
  );
});

it('raises typed definition and onboarding failures at their boundaries', async () => {
  expect(() =>
    definePlugin({ name: 'Invalid', id: 'authored' } as never),
  ).toThrow(DefinitionError);
  const controller = createOnboarding(
    { name: 'Empty' },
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
    expect(error).toBeInstanceOf(OnboardingError);
    expect(error).toMatchObject({ code: 'setup_failed' });
    expect(JSON.stringify(error)).not.toContain('secret');
  }
});

function typeContracts() {
  // @ts-expect-error onboarding codes are not capability codes
  new CapabilityError('setup_failed');
  // @ts-expect-error error causes and raw payloads are not constructor arguments
  new OnboardingError('setup_failed', { cause: 'secret' });
}

void typeContracts;
