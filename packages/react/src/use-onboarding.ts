import { useSyncExternalStore } from 'react';

import type { OnboardingController } from '@texivora/plugin-sdk';

export function useOnboarding(controller: OnboardingController) {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
