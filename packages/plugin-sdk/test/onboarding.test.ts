import { describe, expect, it, vi } from 'vite-plus/test';
import {
  createOnboarding,
  definePlugin,
  type Host,
  type Option,
  ordered,
} from '../src/index.js';

function host(): Host {
  return {
    resolve: vi.fn(async () => ({ page: { label: 'Page' } })),
    submit: vi.fn(async () => {}),
  };
}

const plugin = definePlugin({
  type: 'feature',
  name: 'Notes',
  onboarding: {
    mode: 'steps',
    steps: {
      placement: {
        title: 'Placement',
        prompts: {
          placement: {
            type: 'choice',
            label: 'Placement',
            required: true,
            options: {
              newPage: { label: 'New', default: true },
              existing: { label: 'Existing', default: true, order: -1 },
            },
          },
        },
      },
      target: {
        title: 'Target',
        when: { answer: 'placement', equals: 'existing' },
        prompts: {
          page: {
            type: 'resource',
            label: 'Page',
            required: true,
            source: { name: 'pages', dependsOn: ['placement'] },
          },
        },
      },
    },
  },
});

describe('onboarding', () => {
  it('does not apply setup when disposed during resource resolution', async () => {
    let finish: ((options: Record<string, Option>) => void) | undefined;
    const runtime = host();
    runtime.resolve = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    const controller = createOnboarding(plugin, runtime);
    const pending = controller.submit();
    await Promise.resolve();
    controller.dispose();
    finish!({ page: { label: 'Page' } });
    await expect(pending).rejects.toThrow('disposed');
    expect(runtime.submit).not.toHaveBeenCalled();
  });

  it('locks submission before asynchronous work to prevent duplicate apply calls', async () => {
    let finish: (() => void) | undefined;
    const runtime = host();
    runtime.submit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const controller = createOnboarding(
      { type: 'feature', name: 'Empty' },
      runtime,
    );
    const pending = controller.submit();
    await Promise.resolve();
    await expect(controller.submit()).rejects.toThrow('editable');
    await Promise.resolve();
    finish!();
    await pending;
    expect(runtime.submit).toHaveBeenCalledTimes(1);
  });

  it('preserves declaration order and applies partial orders with stable ties', () => {
    expect(ordered({ a: {}, b: {}, c: {} }).map((x) => x.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(
      ordered({ a: { order: 1 }, b: {}, c: { order: -2 }, d: {} }).map(
        (x) => x.id,
      ),
    ).toEqual(['c', 'a', 'b', 'd']);
    expect(() => ordered({ a: { order: Infinity } })).toThrow();
  });

  it('initializes only the first available default and preserves choices across hidden steps', async () => {
    const controller = createOnboarding(plugin, host());
    expect(controller.getSnapshot().steps[0]?.prompts[0]?.value).toBe(
      'existing',
    );
    await controller.refresh();
    await controller.setAnswer('page', 'page');
    controller.next();
    expect(controller.getSnapshot().activeStep).toBe('target');
    await controller.setAnswer('placement', 'newPage');
    expect(controller.getSnapshot().activeStep).toBe('placement');
    await controller.setAnswer('placement', 'existing');
    expect(controller.getSnapshot().steps[1]?.prompts[0]?.value).toBe('page');
  });

  it('keeps instances isolated and blocks incomplete required prompts', async () => {
    const first = createOnboarding(plugin, host());
    const second = createOnboarding(plugin, host());
    await first.setAnswer('placement', 'newPage');
    expect(second.getSnapshot().steps[0]?.prompts[0]?.value).toBe('existing');
    await expect(second.submit()).rejects.toThrow('Complete');
  });

  it('supports no prompts and submits only visible answers', async () => {
    const runtime = host();
    const empty = createOnboarding({ type: 'feature', name: 'Empty' }, runtime);
    expect(empty.getSnapshot().steps).toEqual([]);
    await empty.submit();
    expect(runtime.submit).toHaveBeenCalledWith({});
    const controller = createOnboarding(plugin, runtime);
    await controller.setAnswer('placement', 'newPage');
    await controller.submit();
    expect(runtime.submit).toHaveBeenLastCalledWith({ placement: 'newPage' });
  });

  it('reports source failures safely and retries', async () => {
    const runtime = host();
    runtime.resolve = vi
      .fn()
      .mockRejectedValueOnce(new Error('secret token'))
      .mockResolvedValue({ page: { label: 'Page' } });
    const controller = createOnboarding(plugin, runtime);
    await controller.refresh();
    expect(controller.getSnapshot().steps[1]?.prompts[0]?.status).toBe('error');
    expect(JSON.stringify(controller.getSnapshot())).not.toContain('secret');
    await controller.retry('page');
    expect(controller.getSnapshot().steps[1]?.prompts[0]?.status).toBe('ready');
  });

  it('ignores stale responses and clears a removed selected option without choosing a new default', async () => {
    const pending: ((options: Record<string, Option>) => void)[] = [];
    const runtime = host();
    runtime.resolve = () =>
      new Promise((resolve) => {
        pending.push(resolve);
      });
    const controller = createOnboarding(plugin, runtime);
    const first = controller.refresh();
    await Promise.resolve();
    const second = controller.retry('page');
    await Promise.resolve();
    pending[1]!({ current: { label: 'Current', default: true } });
    await second;
    pending[0]!({ stale: { label: 'Stale', default: true } });
    await first;
    expect(controller.getSnapshot().steps[1]?.prompts[0]?.value).toBe(
      'current',
    );
    const third = controller.retry('page');
    await Promise.resolve();
    pending[2]!({ other: { label: 'Other', default: true } });
    await third;
    expect(controller.getSnapshot().steps[1]?.prompts[0]?.value).toBe('');
    expect(controller.getSnapshot().steps[1]?.prompts[0]?.error).toContain(
      'no longer',
    );
  });

  it('uses a cached snapshot and unsubscribes listeners', async () => {
    const controller = createOnboarding(plugin, host());
    expect(controller.getSnapshot()).toBe(controller.getSnapshot());
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    unsubscribe();
    await controller.setAnswer('placement', 'newPage');
    expect(listener).not.toHaveBeenCalled();
    controller.dispose();
    await expect(controller.setAnswer('placement', 'existing')).rejects.toThrow(
      'editable',
    );
  });
});
