---
"@texivora/plugin-sdk-drizzle": minor
---

`@texivora/plugin-sdk-drizzle/sqlite` keeps the tables of a plugin in a SQLite database with Drizzle. It needs an async driver, such as the one for Cloudflare D1.

- `fromDrizzle` describes a Drizzle table for a plugin.
- `toDrizzle` makes a Drizzle table from what a plugin described.
- `drizzleStorage` is the storage of a host. It keeps every read and write to the rows of the scope.
