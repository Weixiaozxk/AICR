# AICR · AI 代码评审工作台

**简体中文** | [English](README.en.md)

用三个独立的 Codex 会话检查 Git 提交，分别关注功能正确性、安全性和测试覆盖。工作台将发现合并为带文件、行号和修复建议的风险清单。可以在本地查看结果，也可以用退出码阻止有风险的变更进入下一阶段。

[下载 Windows x64 版](https://github.com/Weixiaozxk/AICR/releases/latest) · [详细指南](docs/guide.zh-CN.md) · [贡献指南](CONTRIBUTING.md) · [MIT 许可](LICENSE)

![AICR 中文工作台的离线演示，包含评分、三个评审角色和风险清单](docs/dashboard.png)

## 快速开始

**Windows 用户**可以从 Releases 下载 AICR.exe，双击启动。程序内置 Node.js，使用 .NET Framework 4.8 和 Edge 或默认浏览器。关闭页面后，可在系统托盘重新打开或退出。发布包未签名，请核对 SHA256SUMS.txt。

**从源码运行**需要 Node.js 22 或 24，无需安装 npm 依赖。

```sh
git clone https://github.com/Weixiaozxk/AICR.git
cd AICR
node review/ui.mjs
```

打开 [本地工作台](http://127.0.0.1:4317)。首页使用离线样例，界面语言为中文。评审记录仅保留在当前页面，刷新前请导出 JSON。

## 本地一键 CI · 不用先上传 GitHub

适合刚用 Codex 改完代码、希望在提交前检查和打包的场景。它读取文件夹当前内容，**包含未提交、未跟踪的文件**，不需要 Git 仓库。编译、测试、打包在本机执行，AI 评审需要联网。

![本地一键 CI，展示四个步骤和运行前的授权范围](docs/local-ci.png)

1. 安装并登录 Codex CLI，用 `codex login status` 确认。Windows 桌面版需能从 PATH 启动 codex.exe。准备下表中项目所需的工具和测试。
2. 打开 **CI/CD → 本地一键 CI**，Windows 点击「选择文件夹」选择项目根目录；其他系统粘贴绝对路径并点击「检测项目」。检测不会执行项目脚本。
3. 展开「查看文件范围」，核对模型将收到的源码、临时副本清单、命令和会话数。确认项目可信且有权发送源码，勾选授权，点击 **一键运行 CI**。文件变动后需要重新检测。
4. 点击各步骤看日志。任一步失败都会停止后续步骤。测试不通过时不会调用模型，AI 未通过时不会打包。点击「评审报告」看风险和建议，修复后重新运行。
5. 全部通过后点击下载。请在刷新、关闭或重新运行前保存文件。工作台不会推送代码、上传产物或自动部署。

| 项目 | 编译与测试 | 下载内容 |
| --- | --- | --- |
| npm | 安装 Node.js 和 npm。有 package-lock.json 时在副本执行 npm ci，声明依赖时必须有锁文件。执行 build、test 脚本，缺少脚本时使用 Node 内置检查 | 有 build 脚本时将 dist、build 或 out 首个输出目录打成 ZIP，否则提供源码 ZIP |
| 无依赖 JavaScript | 使用 Node.js 的 --check 和 --test，请提供可发现的测试，例如 price.test.js | 源码 ZIP |
| Python | 优先使用项目 .venv，否则使用系统 Python。预装项目依赖、pytest 和 build。执行 compileall、pytest | 含 setup.py 或 pyproject.toml 的 project / build-system 配置时生成 wheel，否则提供源码 ZIP |

**安全与限制**　只选择可信项目。临时副本不是安全沙箱，构建、安装和测试脚本拥有你的系统权限，可能联网。不会按 .gitignore 过滤。默认跳过隐藏项、符号链接、node_modules、虚拟环境和常见构建目录等，详见 [文件规则](review/local-ci.mjs)。包含隐藏配置的项目可能需要调整。源码包包含副本清单中的全部文件，分享前请自行检查。

项目最多 5,000 个文件、100 MB。AI 只读取预览列出的 UTF-8 源码，按文件分批，每批补丁最多 80,000 字节，最多 8 批，每批 3 个 Codex 会话，可能产生费用。单文件超限时请拆分。单条本地命令限时 5 分钟。**本功能不会把任意项目转换为 Windows EXE**，下载格式取决于项目构建方式。

## GitHub 云端 CI/CD

**先体验**　打开 [AICR 的 Actions](https://github.com/Weixiaozxk/AICR/actions)，选择一次 CI 运行，点击测试任务查看日志。这里展示的是 AICR 自己的检查。接入你的仓库请按下列步骤操作。

![CI/CD 向导演示，已选择 npm 测试和构建交付](docs/pipeline.png)

1. **选择项目**。先安装 Git，将自己的项目托管到 GitHub，确认仓库允许使用 Actions。打开 AICR 左侧 **CI/CD → GitHub Actions**，Windows 点击「选择文件夹」，其他系统粘贴项目根目录绝对路径，点击「检测项目」。无需 Codex 账号。
2. **选检查内容**。对照下表选择模板。第一次使用建议先只测试，确认通过后再考虑交付。预览中包含将在 GitHub 上执行的命令。
3. **写入项目**。点击按钮只会在本机创建 `.github/workflows/aicr-checks.yml`。如同名文件已存在，请用「复制配置」手动对比合并。其他工作流仍会独立执行。
4. **提交并推送**。在 GitHub Desktop 打开该项目，选中新文件，填写摘要（例如 Add CI checks），点击 Commit，再点击 Push origin。分支受保护时请新建分支并提交 PR。以后每次推送或发起 PR 都会自动检查，即使 AICR 已关闭。
5. **看结果**。用向导底部链接打开项目的 **Actions → AICR checks**。未识别 origin 时可手动进入 GitHub 仓库。绿色表示所选检查通过，红色时点击 **verify** 下失败的步骤查看日志。配置进入默认分支后也可点 **Run workflow** 手动重跑。

| 模板 | 会执行什么 | 可选交付 |
| --- | --- | --- |
| 基础检查 | 检查未解决的 Git 合并标记，适合先体验流程 | 无 |
| Node.js · 内置测试 | 无需安装依赖的项目用 `node --test` | 无 |
| Node.js · npm | 有 package-lock.json 和 test 脚本，执行 `npm ci`、`npm test` | 需 build 脚本输出到 dist/ |
| Python · pytest | Python 3.12，按需安装 requirements.txt，再运行 pytest | 需支持构建 wheel |

**交付包在哪里？** 勾选「测试通过后打包交付」后，推送和手动运行成功时可在该次运行底部的 **Artifacts → build** 下载 dist/，保留 7 天。PR 中会试构建，不上传产物。请检查 dist/ 不含隐私或密钥。工作流不会自动部署生产环境、发布 Release 或调用模型。要强制阻止未通过的 PR 合并，请在 GitHub 仓库规则中将 verify 设为必需检查。

## 本地 AI 评审

1. 安装 Git 与 Codex CLI，确认命令行能运行 `git --version` 和 `codex login status`。
2. 点击「新建评审」，选择可信 Git 项目。默认「最近一次提交」需要至少两次提交。小型项目可选「全部已提交文件」，仅支持纯文本且补丁最多 80,000 字节。同一页面完成评审后可选「上次评审之后」，也可自定义目标分支与待审分支。
3. 确认有权将补丁发送给模型，再开始评审。全量模式会发送已提交文件的完整内容。请先排除敏感信息。所有模式均忽略未提交的改动。每次真实评审启动三个会话，可能产生费用。

命令行也可直接使用。在 **AICR 仓库目录**中执行以下命令，最后一条只评审该仓库自身的提交。评审其他仓库时推荐使用图形界面。

```sh
node review/review.mjs --check
node --test review/test.mjs
node review/review.mjs --demo
node review/review.mjs "$(git merge-base origin/main HEAD)" HEAD
```

离线命令 `--demo` 预设一项 P1，预期得到 70 分并返回 1。每次运行会覆盖 `.aicr/` 中的 Markdown、JSON 和 GitLab Code Quality 报告。

| 退出码 | 结果 |
| --- | --- |
| 0 | ≥ 80 分且没有 P0、P1，仍需人工审批 |
| 1 | 存在 P0、P1 或总分低于 80 |
| 2 | 评审未完成，例如角色超时、无法定位行号、空补丁、二进制文件或补丁超过 80,000 字节 |

满分 100。P0、P1、P2、P3 分别扣 100、30、10、3 分。同一文件同一行命中相同规则只扣一次。修改 [规则库](review/rules) 前可在 [反馈记录](review/feedback.md) 整理误报和漏报，通过独立评审后更新规则。修改内置规则后需重新打包。

## CI/CD 与发布

- [GitHub Actions](.github/workflows/ci.yml) 在 Windows 和 Linux 测试本工具，构建并自检 EXE。推送 `v*` 标签后自动发布 Windows 包和 SHA-256 校验和。公开 PR 不调用模型。
- [GitLab 模板](.gitlab-ci.yml) 提供 MR 评审和模块负责人确认。接入前请按[配置指南](docs/guide.zh-CN.md)替换示例负责人、配置受保护环境、隔离 Runner 和项目测试。桌面端不读取远程审批状态。
- Windows x64 本地构建需要 PowerShell 7、Node.js x64 和 .NET Framework 编译器。执行 `./desktop/build.ps1` 生成 `dist/AICR.exe`，首次构建需要下载对应版本的 Node.js 许可证。

只评审可信仓库。请勿公开含敏感信息的报告。参阅[安全说明](SECURITY.md)。源码采用 MIT 许可，打包的 Node.js 保留其原始许可。
