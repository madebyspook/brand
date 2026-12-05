# Made by Spook Brand

## Architecture

- Maintain `tokens.json` as the single source of truth. Never manually edit generated exports.
- Keep approved brand assets in `assets/`. Keep experiments, project-specific assets and components outside this package.
- Include fonts only when their license permits redistribution.
- Keep token generation dependency-free.
- Run `npm run build` after every token change and commit the regenerated `src/` exports alongside `tokens.json`. Never edit generated exports manually.

## Versioning

- Increment the version in `package.json` and synchronize any corresponding lockfile.
- Distribute versions through matching Git tags after merging the PR.

## Validation

- When changing package exports or assets, verify a clean Git install without a build and test the affected exports in a consumer.
