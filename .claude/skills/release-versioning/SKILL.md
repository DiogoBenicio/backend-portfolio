---
name: release-versioning
description: Bump de versão do portfólio — os 6 arquivos, changelog, semver e tag. Use ao fazer release ou conferir um bump.
---

# Release

Semver: há `feat` desde a última tag → minor; só `fix` → patch. Conferir: `git rev-list --count <última tag>..HEAD`.

Atualize **todos**:

| Arquivo | Campo |
|---|---|
| `README.md` | badge `version` + entrada em `## Changelog` |
| `frontend/src/app/page.tsx` | `vX.Y.Z · Diogo Benício` |
| `frontend/package.json`, `gateway-api/package.json`, `nps-api/package.json` | `"version"` (lockfile versionado → `npm version --no-git-tag-version`) |
| `weather-api/pom.xml` | `<version>` do artefato |

Commit `chore(release): vX.Y.Z`, depois `git tag vX.Y.Z && git push && git push origin vX.Y.Z` (só quando pedido).
