import type { OnboardingController } from '@texivora/plugin-sdk';
import { useSyncExternalStore } from 'react';

export function useOnboarding(controller: OnboardingController) {
  return useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
}
