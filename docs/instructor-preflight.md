# Instructor preflight - starter v0.1.0

> This is the **starter's own preflight**, shipped with the archive. It describes the
> machine that built the starter, not this working copy. Our actual toolchain and run
> results are in `evidence/setup/` and `evidence/INDEX.md`.

| Check | Actual status |
|---|---|
| Source plan review and starter structure | Checked |
| TS/TSX syntax-only transpilation | Checked with globally installed TypeScript; no diagnostics |
| Standalone HTTP helper | Compiled with global TypeScript; Node assertions for write guard, error envelope, and 501 passed |
| Node .mjs syntax | Checked |
| Node version | v22.16.0 |
| npm version | 10.9.2 |
| npm registry access | Failed: EAI_AGAIN registry.npmjs.org |
| Genuine dependency lockfile | Not generated; instructor must generate and redistribute |
| npm ci / Wrangler types / full TypeScript typecheck | Not run |
| React build / Vitest unit/UI/integration / actual browser | Not run |
| Spec Kit v1.4.4 install/init | Not run; proposed version, verify exact flags and generated output |
| Remote Cloudflare resources | Not created or used |

Before distributing a verified course baseline, fill in installed versions, actual command logs, lockfile, Spec Kit init output and any corrections. See README. Never represent the static check as a runtime test pass. The ZIP checksum is supplied separately.
