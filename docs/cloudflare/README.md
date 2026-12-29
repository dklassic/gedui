# Publish 雞駕久 (GEDUI)

Production runs at [gedui.chosenconcept.workers.dev](https://gedui.chosenconcept.workers.dev/). The [default configuration](../../wrangler.jsonc) deploys the `gedui` Worker in the account with the `chosenconcept` subdomain. The GitHub repository variable `GEDUI_ORIGIN` is `https://gedui.chosenconcept.workers.dev`. To update this installation, push to `main` and follow [the release workflow](https://github.com/dklassic/gedui/actions/workflows/ci.yml). Steps 1–3 below are for a new installation.

Workers Static Assets serves the Rust/Wasm app, question banks, illustrations and video index. The [media handler](../../cloudflare/media.mjs) exposes read-only `/media/<sha256>.mp4` links from the private `gedui-clips` R2 bucket. This preserves the same URLs for installation, offline playback and timed exams.

| Component | Deployment |
| --- | --- |
| Website | `target/cloudflare-site/`, about 17.6 MiB, built from the same version as the tested `dist/` |
| Videos | 119 distinct MP4s, 590.1 MiB, covering 136 video IDs. Each object key is the SHA-256 digest followed by `.mp4`. |
| Storage | Progress, notes, exams and downloaded clips stay on each device. Each origin has separate storage. Export progress before moving sites. |

## 1. Choose an account and enable R2

1. In [Cloudflare](https://dash.cloudflare.com/), select the account that should own GEDUI. Under **Workers & Pages**, confirm its `workers.dev` subdomain and check for an existing Worker named `gedui`. Deploying with that name can replace an existing Worker. For the same subdomain as EliseWait, select the account that owns it.
2. [Enable R2](https://developers.cloudflare.com/r2/get-started/) in that account and complete Cloudflare’s checkout. Check [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and [Workers usage](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). A new download of both packs makes 119 media requests before retries.
3. Keep the bucket private, with public bucket access and `r2.dev` disabled. The Worker still **publishes each digest-named MP4**. Use a dedicated bucket containing only the intended clips. Confirm redistribution rights before the public release. The [Bureau's open-use notice](https://www.thb.gov.tw/cp.aspx?n=439) describes attribution and exceptions. Its [privacy page](https://www.thb.gov.tw/cp.aspx?n=385) also discusses prior consent. See [video provenance](../video-import.md#scope-of-use).

## 2. Publish the first release from a local checkout

Run commands at the repository root with Node 24, npm, Bash, rsync, Python 3.11+, rustup and the [preview build tools](../../README.md#try-the-preview). On a fresh checkout, run `npm ci`, install the Playwright browsers and run `npm run videos`. Existing verified files under `.cache/videos/` are reusable.

```sh
npx wrangler whoami
```

If the account is wrong, run `npx wrangler login` with the intended Cloudflare user and check again. If multiple accounts are available, set `CLOUDFLARE_ACCOUNT_ID` in the shell to the chosen account ID. Use the same account for the bucket, Worker and CI credentials.

Create the bucket once. Skip this command if the intended private bucket already exists.

```sh
npm run r2:create
```

After checking the destination, publish the site and video library.

```sh
npm run deploy:first
```

This runs the complete build, Wrangler dry run, Rust, Chromium, WebKit and Cloudflare tests. It verifies all local files, uploads each digest once to remote R2, deploys the Worker, then compares the live homepage, service worker, media index and Wasm to the staged files. It downloads all clips again to check the public bytes. Budget roughly 590 MiB each way. Save Wrangler's version ID and the printed **`GEDUI_ORIGIN`** value.

If an upload fails, retry after fixing the error. It is safe to replace the same digest with verified identical bytes. A failed post-deploy verification can mean the site is already live. Check the reported URL and version before redeploying.

## 3. Enable GitHub Actions deployments

The [workflow](../../.github/workflows/ci.yml) already runs for pull requests, pushes to `main` and manual runs. **Leave `GEDUI_ORIGIN` unset until the first release succeeds.** With no origin, CI builds the study app, runs the available tests and checks the Worker bundle. The video-dependent browser cases skip and the deployment job stays off.

1. Under [repository environments](https://github.com/dklassic/gedui/settings/environments), use `production` with deployments restricted to the `main` branch. Set these **environment secrets**.
   - `CLOUDFLARE_ACCOUNT_ID` is the account ID selected above.
   - `CLOUDFLARE_API_TOKEN` is a dedicated account-scoped token created using [Cloudflare’s Edit Cloudflare Workers template](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/). Keep Wrangler login credentials and tokens out of Git. CI reads clips over HTTPS and requires no R2 upload key.
2. Under [Actions variables](https://github.com/dklassic/gedui/settings/variables/actions), add **repository variable** `GEDUI_ORIGIN` with the HTTPS origin reported by the first deployment. Enter just the URL, without the variable name, a path or a trailing slash.
3. Open [Verify and deploy GEDUI](https://github.com/dklassic/gedui/actions/workflows/ci.yml), choose **Run workflow** on `main`, and check both jobs. Leave Cloudflare’s separate Git integration disconnected to avoid duplicate releases.

For a configured site, the Ubuntu job checks the live video hashes and sizes, restores all 136 cache entries, builds the app and runs the Rust, Cloudflare and Chromium tests. It uploads only the static files to GitHub. The macOS job runs the WebKit suites sequentially against that same build, using [native media codecs](https://playwright.dev/docs/browsers#webkit). It fetches its own verified copy of the MP4s with `--media`. The two jobs together download about 1.15 GiB per release. Each offline exam test uses a temporary browser profile with disk storage.

Only a verified current `main` commit can deploy. The job checks the live bytes after publishing. Credentials are scoped to the deployment step. Pull requests have no deploy step.

## Local rehearsal

Use this route without a Cloudflare subscription. It does not publish anything.

```sh
npm run verify:cloudflare
npm run r2:local
npm run dev:cloudflare
```

Open [the local Worker](http://127.0.0.1:8787/). From a second terminal run `npm run r2:verify -- http://127.0.0.1:8787`. Wait for **可離線使用 / Ready offline**, download both video packs under **Mock exam**, stop the server, reopen the app and start an exam for each licence. Repeat on real phones at the public URL using `/#install`. Check muted autoplay, upfront choices, pause, reset, offline reload and exam recovery.

The service worker requests the canonical root URL during install because Cloudflare [redirects index file URLs](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/). Response rewriting or injected scripts can invalidate the app's offline digests. Keep the release bytes intact.

## Updates and rollback

- **App-only changes** go through GitHub Actions. A normal release reuses the existing bucket.
- **New or corrected videos** need new digest keys. Review the source changes, rebuild with `npm run verify:cloudflare`, then run `npm run r2:upload` before pushing. This uploads the current verified set. Retain older keys for existing clients and rollback. Verify production with `npm run r2:verify -- https://gedui.chosenconcept.workers.dev`.
- **Rollback** by pausing automatic releases (unset `GEDUI_ORIGIN`), running `npx wrangler deployments list` and choosing the last known-good version. Run `npx wrangler rollback VERSION_ID` or use the [Cloudflare deployment dashboard](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/). R2 objects and browser storage have separate lifecycles. Correct the source on `main` before restoring the variable. Reconnect devices and close all app windows so the updated service worker can activate. Preserve learner storage.

## Moving from the old address

New visits to `getui.chosenconcept.workers.dev` redirect to GEDUI. An installed copy may still open the old app offline. Progress and downloaded videos stay with the original address.

1. Finish any active exam. In the original app or [old settings](https://getui.chosenconcept.workers.dev/?legacy=1#settings), choose **Export backup**.
2. [Install GEDUI](https://gedui.chosenconcept.workers.dev/#install) if you use a home screen shortcut. Open the new app, choose **Import backup** in [Settings & backup](https://gedui.chosenconcept.workers.dev/#settings), then check your progress.
3. Download your video packs again before going offline. Keep the old app until you confirm the transfer.

The [legacy Worker](../../cloudflare/legacy.jsonc) serves the original app for recovery. GitHub Actions only updates `gedui`. To restore the redirect manually, stage the recovery build in `target/cloudflare-site/` and run `npx wrangler deploy --config cloudflare/legacy.jsonc` in the same account.
