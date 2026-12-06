# Contract sync

Zod domain schemas live in `src/contracts/` and are **duplicated** in `costride-api/src/contracts/`.

- Bump `CONTRACT_VERSION` in `src/contracts/index.ts` when any exported schema or helper changes meaning.
- Update **both** `costride-web` and `costride-api` in the same change set.
- Import path alias `@costride/shared` maps to `./src/contracts/index.ts` for local convenience only.

Current version: see `CONTRACT_VERSION` export.
