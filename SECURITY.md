# Security Policy

## Reporting a Vulnerability

Report security issues privately to [security@opentechf.org](mailto:security@opentechf.org).
Please do not open a public GitHub issue for a security bug.

Please include:

- The affected version of `@opentf/std`.
- A minimal reproduction.
- The impact: what an attacker gains.
- The runtime: Node.js, Bun, Deno, a browser or an edge worker.

## What to Expect

- We aim to acknowledge a report within **3 working days** and to send an initial
  assessment within **10 working days**.
- Fixes ship in the next release as soon as they are ready.
- We credit reporters in the release notes unless they ask us not to.

Please give us a reasonable window to release a fix before publishing details.

## Supported Versions

Security fixes land on the **latest minor release**. There are no long-term
support branches. Until `1.0`, upgrading to the newest minor is the supported
path to a security fix.

## Scope

In scope is anything in the published `@opentf/std` package that lets untrusted
input do something it should not, including denial of service and prototype
pollution. The [security page](https://js-std.opentechf.org/docs/security) has the
full scope and describes the hardening built into the library.
