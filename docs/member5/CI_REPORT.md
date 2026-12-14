# Hosted continuous integration verification

The [successful GitHub Actions run](https://github.com/2783791097-afk/6106project/actions/runs/49230150086)
verified commit `2f05af0359e3747984d36aa2da11c41e3389fe35` on
feature/member5-testing using Node 22.23.5. Both jobs completed successfully:

- `verify`: compilation of 20 Solidity files, 57 existing contract tests,
  frontend production build and backend syntax check.
- `member5-system`: PostgreSQL service startup, compilation, locked installs,
  Chromium installation, ten system checks, six browser scenarios and artifact
  upload. No system tests or browser scenarios were skipped on this successful run.

The system job uses Ubuntu 24.04. The existing verify job retained its floating
runner and used Ubuntu 26.04. The first hosted system attempt at cd66ba5 failed
before testing because locked Playwright 1.58.2 rejected Ubuntu 26.04. That failed
setup is preserved in `qa/results/initial/ci-first-run.json`; the successful rerun
is not substituted for the failed attempt.

Filtered log evidence and job IDs are in
[ci-verification.json](../../qa/results/hosted/ci-verification.json).
Full logs and the uploaded member5-system-evidence artifact are available through
the run link. Hosted measurements are a separate environment; the report's API
and gas tables continue to refer to the Windows evidence at tested source 519001a.

The final commit after this verification records documentation and evidence only.
It uses `[skip ci]` to avoid repeating the unchanged application/test execution.
This does not represent testing the later documentation commit as executable source.
