# App Router rendering fixture

Local Next.js 16.4.5 app used by the sample article. It is not a production deployment.

`cacheComponents` and `partialPrefetching` are the create-next-app defaults. `turbopack.root` is set so the parent publication lockfile is not treated as this app's workspace root. The layout does not load Google fonts.

Canonical stored run: `results/runs/20261109T160600Z/`. The failed build log is in `failed/`. The successful build log is in `success/`.

```bash
npm ci
RESULT_RUN_ID=another-run-id node run-experiment.mjs
```

Do not start a second copy while one is running. The script writes only the directory named by `RESULT_RUN_ID` and then exits.
