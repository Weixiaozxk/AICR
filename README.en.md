# AICR · AI Code Review Workbench

[简体中文](README.md) | **English**

Review committed Git changes with three independent Codex sessions covering correctness, security and test coverage. AICR combines their findings into a scored list with file locations and suggested fixes. Inspect results locally or use exit codes to block risky changes in CI.

[Windows x64 releases](https://github.com/Weixiaozxk/AICR/releases/latest) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

![Offline demo of the Chinese dashboard showing a score, three reviewers and findings](docs/dashboard.png)

## Quick start

**On Windows**, download AICR.exe from Releases and double-click it. The portable build includes Node.js and uses .NET Framework 4.8 and Edge or your default browser. Reopen or quit from the system tray. The executable is unsigned. Check it against SHA256SUMS.txt.

**From source**, use Node.js 22 or 24. No npm dependencies are required.

```sh
git clone https://github.com/Weixiaozxk/AICR.git
cd AICR
node review/ui.mjs
```

Open the [local dashboard](http://127.0.0.1:4317). It starts with an offline example. The interface and model feedback are in Chinese. Export JSON before refreshing the page to keep your results.

## Review your project

1. Install Git and the Codex CLI. Verify that `git --version` and `codex login status` work.
2. Choose **新建评审** (New review). Enter the absolute path to a trusted local repository, the base branch and the head, for example `origin/main` and `HEAD`.
3. Confirm you have permission to send the patch to the model, then choose **开始评审** (Start review). AICR compares the merge base with the head, excluding uncommitted changes. Each live review starts three sessions and may incur charges.

For the CLI, run these commands inside the **AICR checkout**. The final command reviews that checkout itself. Use the UI to select a different repository.

```sh
node review/review.mjs --check
node --test review/test.mjs
node review/review.mjs --demo
node review/review.mjs "$(git merge-base origin/main HEAD)" HEAD
```

The offline `--demo` includes one P1 finding and intentionally exits with code 1 and a score of 70. Each review replaces the Markdown, JSON and GitLab Code Quality reports in `.aicr/`.

| Exit | Meaning |
| --- | --- |
| 0 | Score ≥ 80 with no P0 or P1. Human approval is still required. |
| 1 | P0 or P1 present, or score below 80 |
| 2 | Incomplete review, including timeouts, invalid locations, empty or binary diffs and patches over 80,000 bytes |

Scores start at 100. P0, P1, P2 and P3 deduct 100, 30, 10 and 3 points respectively. Findings with the same rule, file and line count once. Record false positives and missed issues in the [feedback log](review/feedback.md). Review [rule changes](review/rules) separately and rebuild the executable to include them.

## CI/CD and releases

- [GitHub Actions](.github/workflows/ci.yml) tests AICR on Windows and Linux, then builds and checks the EXE. Pushing a `v*` tag publishes the Windows build and its SHA-256 checksum. Public pull requests do not run model sessions.
- The [GitLab template](.gitlab-ci.yml) adds MR reviews and manual sign-off. Replace the example groups in [CODEOWNERS](.gitlab/CODEOWNERS), protect the review environments, add project tests and provide an isolated runner with Git, Node.js and Codex. Enforce pipeline success and owner approval on protected branches. The desktop UI does not fetch remote approvals.
- To build locally on Windows x64, use PowerShell 7, x64 Node.js and the .NET Framework compiler. Run `./desktop/build.ps1` to create `dist/AICR.exe`. The first build downloads the corresponding Node.js license.

Review trusted repositories only. Keep sensitive reports private. Read the [security notes](SECURITY.md). AICR is MIT licensed. Bundled Node.js retains its original license.
