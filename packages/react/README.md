# @texivora/plugin-sdk-react

Use `useOnboarding(controller)` to subscribe to the core controller's cached snapshot through React's external-store API. The adapter exports hooks only. Your application owns markup, inputs, navigation, loading states and submission feedback, and calls controller methods to update answers, navigate, retry and submit.

The application creates the controller, calls `refresh()` to load resources and disposes it when the attempt ends. Unmounting the hook detaches its subscription without disposing the controller. The Notes example demonstrates application-owned form and prompt components; these are not SDK exports.

Replace the earlier `OnboardingForm` and `OnboardingPrompt` imports with application components using `useOnboarding`. Real hosts must authorize and validate setup on the server.
