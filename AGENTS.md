# Made by Spook Brand

## Architecture

- Maintain `tokens.json` as the single source of truth. Never manually edit generated exports.
- Keep approved brand assets in `assets/`. Keep experiments, project-specific assets and components outside this package.
- Include fonts only when their license permits redistribution.
- Keep token generation dependency-free.

## Versioning

- Increment the version in `package.json` and synchronize any corresponding lockfile.
- Distribute versions through matching Git tags after merging the PR.

## Validation

- Run `npm run build` for token changes.
- When changing package exports or assets, verify a clean Git install and the affected consumer build.
