# Contributing to Walkthrough

Thanks for helping. Walkthrough is built and open-sourced by the team at [PresenceWave](https://presencewave.com). Bug reports, ideas, docs fixes and pull requests are all welcome.

Please follow our [code of conduct](CODE_OF_CONDUCT.md) in all project spaces.

## Asking a question

Use [Discussions](https://github.com/JulioLabs/walkthrough-codex/discussions) for questions, ideas you'd like to talk through, and showing how you use Walkthrough. Issues are for bugs and concrete feature requests.

## Reporting a bug

[Open an issue](https://github.com/JulioLabs/walkthrough-codex/issues/new/choose) and choose **Bug report**. The most useful things to include:

- what you ran (the `$codex-walkthrough start …` line, or the CLI command) and what you expected;
- the output of `bin/walkthrough doctor`;
- your OS, and whether you use a release download or a checkout;
- the end of `.walkthrough/<session>/studio.log` if the window misbehaved.

Please remove anything private (URLs, tokens, screenshots of internal apps) before you post.

## Suggesting a feature

Open an issue and choose **Feature request**. Describe what you were reviewing and where Walkthrough got in the way; that's more useful than a proposed solution. For bigger changes, please open an issue before writing code so we can agree on the approach.

## Security issues

Please **don't** open a public issue. [Report it privately](https://github.com/JulioLabs/walkthrough-codex/security/advisories/new) instead; see [SECURITY.md](SECURITY.md).

## Pull requests

1. Fork, then create a branch from `main`.
2. Set up: `bin/walkthrough setup` (see [docs/development.md](docs/development.md)).
3. Make your change. Keep pull requests focused: one fix or feature each.
4. Run the checks:
   ```bash
   for f in bin/walkthrough studio/main.js studio/preload.js studio/lib/*.js studio/ui/*.js; do node --check "$f"; done
   test/smoke.sh
   ```
5. Update the docs if behaviour changes. If Codex should behave differently, change `SKILL.md`, which is the source of truth for that.
6. Open the pull request and describe what changed and how you tested it. Add a screenshot or short clip for UI changes. CI must pass, and a maintainer will review it; we squash-merge.

### Principles we'll hold pull requests to

- **No AI, auth or API keys in the app.** The window is only a screen for the user's own Codex session. That's what keeps Walkthrough within OpenAI's terms; see [docs/how-it-works.md](docs/how-it-works.md).
- **The reviewed page is untrusted.** Don't give it any way to reach the bridge, the preload API or Codex.
- **Reviews log feedback; they don't change the product.** Keep that default in `SKILL.md`.
- **No new runtime dependencies in `bin/walkthrough`.** It runs on plain Node.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
