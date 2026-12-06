# Made by Spook Brand

## Architecture

- Maintain `tokens.json` as the single source of truth for shared styling values.
- Keep approved brand assets in `assets/`. Keep experiments, project-specific assets and components outside this repository.
- Include fonts only when their license permits redistribution.
- Keep token generation dependency-free.
- Run `node scripts/build.mjs` after every token change and include the regenerated `src/` exports in the same commit as `tokens.json`. Never edit generated exports manually.
- Consumers fetch individual files from GitHub’s `main` branch.

## Versioning

- Record the project version in `README.md` and use that value in versioned PR titles and Git tags.

## Validation

- When changing generated exports, verify that they work as standalone files in a consumer.
