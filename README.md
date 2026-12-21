# factoritron-sandbox

Throwaway test repo. It mirrors how alilibx/wirdak ships (CI, e2e, staging and production deploys, release-please), so an agent factory can be tested on it. Nothing here is real.

## The app

A small to-do list in plain HTML, CSS and JavaScript. It has no framework, no backend and no sign-in. You can add, tick and delete items, and the page shows how many are still open. The list is kept in the browser's `localStorage`. The footer shows the app's version from `package.json` and the commit it was built from.

- `web/todos.mjs` holds the list rules: add, tick, delete and count. It doesn't save anything. The page and the tests both use it.
- `web/storage.mjs` is the stored format: the `localStorage` key, and how the list is written and read back. A change that lists already saved can't be read with needs a migration, and a revert can't undo one.
- `web/app.js` connects the list rules to the page, and saves the list through `web/storage.mjs`.
- `scripts/build.mjs` copies `web/` to `dist/` and writes the version and commit into the footer.

## Commands

- `npm test` runs the unit tests in `test/` with `node --test`. CI runs it as the `check` job.
- `npm run build` builds the site into `dist/`.
- `npm start` builds the site and serves it at http://127.0.0.1:3000/. Set `PORT` to use another port.
- `npm run e2e` builds the site, serves it on a free port and fetches the page and its files. The E2E workflow runs it as the `e2e` job.

There are no dependencies to install.

## Deploys

Deploys are real. `.github/workflows/deploy.yml` builds the site with the Vercel CLI and uploads it to Vercel.

- Every push to `main` runs CI, then deploys that commit to staging at https://factoritron-sandbox-stg.vercel.app.
- Then release-please runs. When it creates a release, the new tag deploys to production at https://factoritron-sandbox.vercel.app. Production deploys release tags only, and the `production` environment needs Ali's approval.
- To redeploy or roll back, run the Deploy workflow by hand with an environment and a ref.

## One-time setup

Ali sets these up once, outside the repo. Deploys fail until they exist.

In Vercel:

1. Create a project named `factoritron-sandbox`.
2. Give production the domain `factoritron-sandbox.vercel.app`.
3. Add a custom environment named `staging`, with the domain `factoritron-sandbox-stg.vercel.app`.
4. Create a token for GitHub Actions.

In GitHub, in this repo's settings:

1. Add the repository variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`. They are in the project's settings in Vercel, and in `.vercel/project.json` after `vercel link`.
2. Add the secret `VERCEL_TOKEN` to the `staging` environment and to the `production` environment.
