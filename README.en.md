# BoardLens-AICR · Code review for Linux, MCUs and more

[简体中文](README.md) | **English**

Review source folders or committed Git changes with three independent Codex sessions covering correctness, security and test coverage. AICR combines their findings into a scored list with file locations and suggested fixes. Inspect results locally or use exit codes to block risky changes in CI.

[Windows x64 releases](https://github.com/Weixiaozxk/BoardLens-AICR/releases/latest) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

![BoardLens home with folder review and Git comparison](docs/dashboard.png)

## Quick start

**On Windows**, download AICR.exe from Releases and double-click it. The portable build includes Node.js and uses .NET Framework 4.8 and Edge or your default browser. Reopen or quit from the system tray. The executable is unsigned. Check it against SHA256SUMS.txt.

**From source**, use Node.js 22 or 24. No npm dependencies are required.

```sh
git clone https://github.com/Weixiaozxk/BoardLens-AICR.git
cd BoardLens-AICR
node review/ui.mjs
```

Open the [local dashboard](http://127.0.0.1:4317). Screenshots use sample login status, paths and files. The home screen opens code review. Select 查看示例报告 to explore an offline example without adding it to your review history. The interface and model feedback are in Chinese. Export JSON before refreshing the page to keep your results.

## First launch · Environment

At startup AICR checks Codex CLI and Git versions, queries Codex login status and shows the current Node.js version. Windows checks PATH first, then looks for the CLI in the Codex desktop app directory and Git in its local runtime. **It never installs, updates, signs in or calls a model automatically.** AICR does not store login credentials. The demo and GitHub Actions wizard work without Codex.

Open **环境设置 → 查看官方安装说明** and confirm to visit the [official instructions](https://developers.openai.com/codex/cli/). Installation is your choice. Run `codex login` yourself if needed, then click **重新检测** (Recheck). Quit from the tray and restart after installation or PATH changes. For unconfirmed status, check `codex login status` in a terminal.

## AI Review · Review a folder directly

Sign in to Codex CLI. **No Git, SDK, compiler or test framework is required.** For example, select a folder containing uart.c and its headers to review an MCU interrupt handler.

![Folder review with Linux and MCU sources detected](docs/folder.png)

1. Open **代码评审** (Code review). On Windows use **选择文件夹** (Choose folder). Elsewhere paste the absolute path and click **扫描文件** (Scan). Scanning reads local files without running project scripts.
2. Check the suggested profile or choose one manually. The same three roles cover correctness, security and tests. Specialist instructions run in those sessions without additional roles.
3. Filter and select files. Filtering only changes visibility. Select all and Clear affect visible rows. The scope and session count update automatically after selection changes. Check the file list and estimated usage before consenting. Three sessions run per batch and may incur charges.
4. Search by file or issue and filter by severity or category. Expand a finding to copy the issue and fix, or export the report as JSON. For Git revisions choose **Git 提交对比** (Compare commits).

| Profile | Focus |
| --- | --- |
| General | General review of C/C++, Python, JavaScript, Java, Rust, Go, shell, RTL and other text sources |
| Linux | Driver cleanup, locks and IRQs, DMA, user pointers, device trees and power management |
| MCU | Register updates, ISR shared state, RTOS, timer wraparound, watchdogs and flash power loss |
| Linux + MCU | Both profiles for projects with host and firmware code |

Automatic selection uses filenames and code patterns. This is static review of selected UTF-8 files. It does not compile kernels or firmware, verify hardware timing or flash devices. Supported names include .c, .h, .cpp, .S, .ld, .dts, .dtsi, Kbuild and Kconfig. See the [scanner](review/folder.mjs). Uncommitted files are eligible and .gitignore is not applied. Hidden entries, symlinks and some build directories are skipped. Empty, non-UTF-8, over 2 MB or excessively long-line files appear as exclusions. Deselect sensitive files.

Scan at most 5,000 candidate files and 50 MB. Long sources are split by line with original line numbers. Each review supports up to eight independent batches of 80,000 patch bytes each. Batches do not share context. Select a driver or module subdirectory for large kernel trees.

## CD delivery · Choose the destination

Open **产物交付 CD** and select the latest successful local CI artifact or an existing file. Manually selected files have not passed AICR verification. To keep just the report, export JSON from the overview. **Completing a review never uploads files automatically.**

![Example CD destination selection](docs/delivery.png)

| Destination | Behavior and requirements |
| --- | --- |
| Browser download (default) | Uses browser download settings |
| Local or mounted directory | Choose a location in the Edge or Chrome native save dialog |
| GitHub Release | Requires authenticated gh CLI and an existing owner/repo and release tag. Public repositories expose attachments publicly. Existing names are not overwritten |
| Artifact server / Linux host | Uses scp to copy to an existing absolute directory with a unique filename prefix. Configure noninteractive SSH keys, trusted host fingerprints and write permissions first. No remote execution |
| Mounted MCU firmware volume | For drag-and-drop devices only. Choose a compatible UF2, HEX or BIN in the native save dialog. Writing can trigger immediate flashing or reset. Verify the device yourself |

Remote transfers pass through the local service and accept files up to 100 MB. Use standard filenames starting with a letter or digit and no spaces. Accepted formats include ZIP, wheel, ELF, KO and DTB. See [delivery code](review/delivery.mjs). No direct J-Link, ST-Link or serial flashing. Verify the target, version, permissions and backups before delivery.

## One-click local CI · No GitHub upload required

Check your work before committing it. The runner reads the current folder, **including uncommitted and untracked files**. No Git repository is required. Builds, tests and packaging run locally. AI review requires a network connection.

![Local CI preview with four steps and consent before execution](docs/local-ci.png)

1. Install and sign in to Codex CLI. Verify with `codex login status`. On Windows, check detection in 环境设置. Prepare your tools and tests as listed below.
2. Open **构建与测试 CI → 本地一键 CI** (Local CI). On Windows click **选择文件夹** (Choose folder). Elsewhere paste the absolute project root and click **检测项目** (Detect). Detection does not execute project scripts.
3. Expand **查看文件范围** (File scope). Review the source list sent to the model, the temporary copy manifest, commands and session count. Confirm you trust the project and may send those files. Click **一键运行 CI** (Run CI). Detect again if files change.
4. Expand each stage to see its log. Failure stops subsequent stages. Failed tests prevent model calls. Failed AI reviews prevent packaging. Open **评审报告** (Review report) for findings and rerun after fixing them.
5. Download the artifact before refreshing, closing or starting another run. No automatic push, artifact upload or deployment occurs.

| Project | Build and test | Download |
| --- | --- | --- |
| npm | Install Node.js and npm. A package-lock.json triggers npm ci in the copy and is required for declared dependencies. Uses build and test scripts, falling back to built-in Node checks when absent | ZIP of the first output directory among dist, build and out when a build script exists. Otherwise a source ZIP |
| Dependency-free JavaScript | Node --check and --test. Supply discoverable tests such as price.test.js | Source ZIP |
| Python | Uses project .venv first, then system Python. Install project dependencies, pytest and build before running compileall and pytest | Wheel for setup.py or project / build-system sections in pyproject.toml. Otherwise a source ZIP |

**Safety and limits.** Only run trusted projects. The temporary copy is not a security sandbox. Install, build and test scripts have your user permissions and may access the network. The runner does not apply .gitignore. It skips dotfiles, symlinks, node_modules, common virtual environments and build folders. See [file rules](review/local-ci.mjs). Projects requiring hidden configuration may need adjustments. Source ZIPs contain the full copy manifest. Inspect before sharing.

Limit of 5,000 files and 100 MB. Only listed UTF-8 source files go to the model. Each batch holds whole files up to 80,000 patch bytes. Up to eight batches with three Codex sessions each may incur charges. Split oversized files. Individual local commands have a five-minute timeout. Packaging follows your project type and does not automatically convert projects into Windows executables.

## GitHub cloud CI/CD

**Try it first.** Visit [AICR Actions](https://github.com/Weixiaozxk/BoardLens-AICR/actions), open a CI run and click a test job to see its logs. Those runs check AICR itself. To check your project, follow these steps.

![GitHub Actions setup wizard](docs/pipeline.png)

1. **Select your project.** Install Git, host your repository on GitHub and enable Actions. Choose **构建与测试 CI → GitHub Actions** in the sidebar. Use **选择文件夹** (Choose folder) on Windows or paste the absolute path to your Git root. Click **检测项目** (Detect project). No Codex login is needed.
2. **Pick a template.** See the table below. Start with tests only and review the commands before enabling artifact delivery.
3. **Write the workflow.** Click **写入项目** (Write to project) to create `.github/workflows/aicr-checks.yml` locally. If it already exists, use **复制配置** (Copy configuration) to compare and merge manually. Other workflows continue to run independently.
4. **Commit and push.** In GitHub Desktop select the new file, enter a summary such as Add CI checks, click Commit and then Push origin. Use a branch and PR for protected branches. Future pushes and PRs trigger checks even when AICR is closed.
5. **Check results.** Follow the link at the bottom of the wizard or open **Actions → AICR checks** in your GitHub repository. Green means the selected checks passed. For red runs, inspect the failing step under **verify**. Once the workflow reaches the default branch, use **Run workflow** for manual runs.

| Template | Checks | Optional delivery |
| --- | --- | --- |
| Basic | Detect unresolved Git merge markers only | None |
| Node.js built-in | `node --test` without installing packages | None |
| Node.js npm | `npm ci` and `npm test` with package-lock.json and a test script | Requires build script producing dist/ |
| Python pytest | Python 3.12, optional requirements.txt, then pytest | Requires wheel support |

**Download builds.** Enable **测试通过后打包交付** (Build after tests). On successful pushes and manual runs, download dist/ under **Artifacts → build** within seven days. PR builds skip uploading. Keep secrets out of dist/. Generated workflows do not deploy, publish releases or call Codex. To block merging on failures, make verify a required check in your GitHub repository rules.

## Git revision review

1. Install Git and the Codex CLI. Verify that `git --version` and `codex login status` work.
2. Choose **代码评审 → Git 提交对比** (Compare Git revisions). Choose a trusted Git checkout. The default compares the two most recent commits. You can also select all committed files for small text projects (patch limit 80,000 bytes) or enter custom Git refs. After a review, select 上次评审之后 to compare against the last reviewed commit for that path in this page session.
3. Confirm you have permission to send the patch to the model, then choose **开始评审** (Start review). Full review sends the complete committed content. Exclude sensitive files first. All modes ignore uncommitted changes. Each live review starts three sessions and may incur charges.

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
