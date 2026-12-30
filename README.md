# BoardLens-AICR · Linux、MCU 与通用代码评审

**简体中文** | [English](README.en.md)

用三个独立的 Codex 会话检查源码文件夹或 Git 提交，分别关注功能正确性、安全性和测试覆盖。工作台将发现合并为带文件、行号和修复建议的风险清单。可以在本地查看结果，也可以用退出码阻止有风险的变更进入下一阶段。

[下载 Windows x64 版](https://github.com/Weixiaozxk/BoardLens-AICR/releases/latest) · [详细指南](docs/guide.zh-CN.md) · [贡献指南](CONTRIBUTING.md) · [MIT 许可](LICENSE)

![BoardLens 首页，选择文件夹评审或 Git 提交对比](docs/dashboard.png)

## 快速开始

**Windows 用户**可以从 Releases 下载 AICR.exe，双击启动。程序内置 Node.js，使用 .NET Framework 4.8 和 Edge 或默认浏览器。关闭页面后，可在系统托盘重新打开或退出。发布包未签名，请核对 SHA256SUMS.txt。

**从源码运行**需要 Node.js 22 或 24，无需安装 npm 依赖。

```sh
git clone https://github.com/Weixiaozxk/BoardLens-AICR.git
cd BoardLens-AICR
node review/ui.mjs
```

打开 [本地工作台](http://127.0.0.1:4317)。文档截图中的登录状态、路径和文件均为演示数据。首页直接进入「代码评审」。点击「查看示例报告」可离线体验筛选和复制建议，示例不进入评审记录。评审记录仅保留在当前页面，刷新前请导出 JSON。

## 首次打开 · 环境设置

启动时检查 Codex CLI 和 Git 的版本、Codex 登录状态，并显示 Node.js 版本。Windows 先查找 PATH，找不到时再检查 Codex 桌面应用目录和本地运行时中的 Git。**不会自动安装、更新、登录或调用模型**。AICR 不保存登录凭据。未找到 CLI 时也可以使用演示和 GitHub Actions 配置向导。

打开「环境设置 → 查看官方安装说明」，确认后才会打开 [OpenAI 文档](https://developers.openai.com/codex/cli/)。是否安装由你决定。需要登录时自行在终端执行 `codex login`，然后点击「重新检测」。安装后或修改 PATH 后，请从托盘退出并重启应用。未能确认时可在终端用 `codex login status` 排查。

## AI Review · 直接检查文件夹

只需已登录的 Codex CLI，**不用 Git、SDK、编译器或测试框架**。例如检查 MCU 的 UART 中断，选择包含 uart.c 和对应头文件的源码目录即可。

![文件夹评审示例，自动识别 Linux 和 MCU 混合源码](docs/folder.png)

1. 打开侧边栏 **代码评审**。Windows 点「选择文件夹」；其他系统粘贴绝对路径，点击「扫描文件」。扫描只在本机读取文件，不执行项目脚本。
2. 检查自动推荐的模式，必要时手动切换。三个角色始终检查功能、安全与测试覆盖。专项模式在同样的会话中加入下列检查，不额外增加角色。
3. 过滤路径并勾选文件。过滤只影响列表显示，全选和清空作用于当前可见项。修改勾选后会自动更新范围和会话数。核对文件清单与调用次数，确认有权发送后启动。每批使用三个 Codex 会话，可能产生费用。
4. 在评审报告中搜索文件或问题，按风险级别和检查项筛选。展开后可复制问题与建议，或导出完整 JSON。对比版本请在「代码评审」选择「Git 提交对比」。

| 模式 | 重点 |
| --- | --- |
| 通用 | C/C++、Python、JavaScript、Java、Rust、Go、Shell、RTL 等文本源码的通用风险 |
| Linux | 驱动资源释放、锁与 IRQ、DMA、用户指针、DTS、电源管理 |
| MCU | 寄存器读改写、ISR 共享状态、RTOS、超时回绕、看门狗和 Flash 掉电 |
| Linux + MCU | 同时应用两组专项检查，适合主控和固件共存的项目 |

自动识别根据文件名和代码特征推荐。只对勾选的 UTF-8 源码做静态 AI 评审，**不会编译内核或固件、验证硬件时序或执行烧录**。支持 .c、.h、.cpp、.S、.ld、.dts、.dtsi、Kbuild、Kconfig 等，完整清单见 [文件扫描器](review/folder.mjs)。不读取 .gitignore，未提交文件也可能被选中。隐藏项、符号链接和部分生成目录跳过，空文件、非 UTF-8、超过 2 MB 或含超长行的文件会列为排除项。请先排除敏感文件。

扫描上限为 5,000 个候选文件、50 MB。长文件按行拆分并保留源行号，每次最多 8 批，每批补丁最多 80,000 字节。批次之间不共享上下文。大型内核树请按驱动或模块选择子目录。

## CD 交付 · 文件去哪里

点击侧栏 **产物交付 CD**，选择本次已通过的本地 CI 产物，或自行选择已有文件。手动选择的文件未经本工具验收。只想保留评审报告时，在报告页导出 JSON 即可。**评审完成不会自动上传。**

![选择 CD 交付目标的示例](docs/delivery.png)

| 目标 | 行为与准备 |
| --- | --- |
| 浏览器下载（默认） | 使用浏览器的下载目录 |
| 本地或挂载目录 | 通过 Edge / Chrome 原生保存窗口选定路径 |
| GitHub Release | 用已登录的 gh CLI 上传到已有 owner/repo 和标签。公开仓库的附件会公开，不覆盖同名附件 |
| 制品服务器 / Linux 主机 | 通过 scp 复制到现有绝对路径。先配置免交互 SSH 密钥、主机指纹及写入权限。文件名附加随机前缀，不执行远程程序 |
| MCU 挂载式固件盘 | 只适用于支持拖放升级的设备。选用匹配板型的 UF2、HEX 或 BIN，通过原生保存窗口写入。写入可能立即触发烧录或重启，须自行核实设备状态 |

远程交付经本地工作台转发，单文件最多 100 MB，使用英文或数字开头、无空格的标准文件名。支持 ZIP、wheel、ELF、KO、DTB 等格式，详见 [交付实现](review/delivery.mjs)。当前不直接操作 J-Link、ST-Link 或串口烧录器。交付前请核对版本、目标、权限和备份。

## 本地一键 CI · 不用先上传 GitHub

适合刚用 Codex 改完代码、希望在提交前检查和打包的场景。它读取文件夹当前内容，**包含未提交、未跟踪的文件**，不需要 Git 仓库。编译、测试、打包在本机执行，AI 评审需要联网。

![本地一键 CI，展示四个步骤和运行前的授权范围](docs/local-ci.png)

1. 安装并登录 Codex CLI，用 `codex login status` 确认。Windows 用户可在「环境设置」中确认已识别 Codex。准备下表中项目所需的工具和测试。
2. 打开 **构建与测试 CI → 本地一键 CI**，Windows 点击「选择文件夹」选择项目根目录；其他系统粘贴绝对路径并点击「检测项目」。检测不会执行项目脚本。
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

**先体验**　打开 [AICR 的 Actions](https://github.com/Weixiaozxk/BoardLens-AICR/actions)，选择一次 CI 运行，点击测试任务查看日志。这里展示的是 AICR 自己的检查。接入你的仓库请按下列步骤操作。

![GitHub Actions 配置向导](docs/pipeline.png)

1. **选择项目**。先安装 Git，将自己的项目托管到 GitHub，确认仓库允许使用 Actions。打开 AICR 左侧 **构建与测试 CI → GitHub Actions**，Windows 点击「选择文件夹」，其他系统粘贴项目根目录绝对路径，点击「检测项目」。无需 Codex 账号。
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

## Git 版本评审

1. 安装 Git 与 Codex CLI，确认命令行能运行 `git --version` 和 `codex login status`。
2. 点击「代码评审 → Git 提交对比」，选择可信 Git 项目。默认「最近一次提交」需要至少两次提交。小型项目可选「全部已提交文件」，仅支持纯文本且补丁最多 80,000 字节。同一页面完成评审后可选「上次评审之后」，也可自定义目标分支与待审分支。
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
