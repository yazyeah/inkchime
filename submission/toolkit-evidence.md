# AWS Agent Toolkit evidence for Inkchime

[Local command output](toolkit-verification.txt) · [Typeset copy of the output](toolkit-verification.png) · [Amplify configuration](../amplify.jsonc) · [Build script](../scripts/build.mjs)

## Tooling

We installed the AWS Amplify skill for Codex using AWS Agent Toolkit. The installed skill metadata reports v3. The captured local check used AWS CLI 2.43.7 on Windows. These commands install the skill and list the result on a development machine with a current AWS CLI.

```sh
aws agent-toolkit add-skill --skill-name aws-amplify --agent codex
aws agent-toolkit list-installed-skills --agent codex
```

## How the skill shaped the build

The Amplify skill guided the choice of a frontend-only project and the deployment configuration. The photograph, pen input, instrument model and recording can all live on the recipient's device. The app needs static hosting for the initial request. The fragment of a shared URL holds a compact score that the browser can read locally.

We used the skill's frontend workflow to initialize the project from its root. We set the install command to `npm ci`, the build command to `npm run build` and the output directory to `dist`. The build bundles the sample landscape, star field, browser runtime, styles, fonts and notices into one HTML file. The optional “Trailhead” recording is copied to `dist/media/` for playback on demand. Each downloaded letter carries the whole instrument and the recipient’s score. It works with the network disconnected.

```sh
aws amplifygen3 local init --app inkchime --type frontend-only --skip-install
npm ci
npm test
npm run build
```

The captured verification re-ran local initialization against the configured project. The configuration digest was unchanged. The text file records the installed skill, version, skill digest, successful initialization and resulting configuration digest. Git line-ending conversion can change a file digest between checkouts.

## Production check

On December 14, 2026, we deployed the [tested source](https://github.com/yazyeah/inkchime/tree/5c6339b470ae16f870476a3666beb470a991d044) to preview and then to [production](https://inkchime.amplify.app/) with the Amplify Gen 3 CLI. Both environments served the same HTML and sample recording as the local build. No backend was provisioned.

We opened the public site in a fresh browser session. We played a sketch, drew a line, undid it, opened a gift, broke the seal and checked that a page reload cleared the note. At a mobile viewport, we also opened [Trailhead](https://inkchime.amplify.app/?paint=trailhead) and verified the audio file against the local recording.

[Amplify deployment documentation](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-deployments.html)
