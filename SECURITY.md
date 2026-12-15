# Security policy

## Supported versions

Security fixes go into the latest release. Please update before reporting.

## Reporting a vulnerability

**Please don't open a public issue.** Report it privately on GitHub instead:
**[Security → Report a vulnerability](https://github.com/JulioLabs/walkthrough-codex/security/advisories/new)**.

Include what you found, how to reproduce it, and what an attacker could do with it. We'll acknowledge the report, keep you updated while we fix it, and credit you in the advisory if you'd like.

## What's in scope

Walkthrough's security model is described in [docs/how-it-works.md](docs/how-it-works.md#security). Reports we especially want:

- a page under review reaching the CLI bridge, the window's preload API, or Codex;
- page content being treated as instructions to Codex in a way `SKILL.md` doesn't guard against;
- the socket, token or `active.json` being readable or usable by another local user;
- the window app running code it shouldn't, or the installers doing something unexpected.

Out of scope: problems in the sites you review, and issues in Codex itself (report those to [OpenAI](https://www.openai.com/responsible-disclosure-policy)).
