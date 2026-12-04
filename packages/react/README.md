# @texivora/plugin-react

Use `useOnboarding(controller)` to subscribe to the core controller's cached snapshot. Compose `OnboardingForm` and `OnboardingPrompt` with your own heading, navigation and submit button. Both components accept native element props and children; custom controls can use the hook directly. No component creates a controller or starts resource lookups implicitly. The owner creates the controller, calls `refresh()` and disposes it when the attempt ends.

The minimal prompt renderer supports text, single-choice and resource prompts. It hides prompts outside the active step, reports loading/empty/failure states and offers source retry. Form submission delegates to the controller and displays a safe failure message. Real hosts must authorize and validate setup on the server.
