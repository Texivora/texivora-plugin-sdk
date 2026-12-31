---
"@texivora/plugin-sdk-react": patch
---

A view that fails inside another plugin's component is tried again and reported on its own, so that the host hears which plugin failed. What is around it stays.
