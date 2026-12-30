# Codex 项目评审工具

## Windows 单文件版

双击 dist/AICR.exe 即可在 Windows x64 上打开工作台。使用系统 .NET Framework 4.8 和 Edge，未找到 Edge 时使用默认浏览器。已内置 Node.js、界面和打包时的规则。每次启动会解压到独立的临时目录，自动选择本机空闲端口。关闭页面后，你仍可通过系统托盘的 AICR 图标重新打开。完成评审并导出报告后，右键托盘图标选择“退出 AICR”停止服务并清理临时目录。

真实评审需要已登录的 Codex CLI。仅 Git 提交对比需要 Git，文件夹评审无需 Git。Windows 优先查找 PATH，再检查 Codex 桌面应用目录及其本地运行时。GitLab CI/CD 配置仍由项目仓库管理，EXE 不启动流水线，也不读取远程审批状态。

修改规则或程序后，在 Windows x64 上通过 PowerShell 7 运行 `./desktop/build.ps1` 重新打包。构建使用本机 x64 Node.js、对应版本的官方许可证和系统 C# 编译器。可用 `dist\AICR.exe --self-test` 静默验证内置服务和资源，退出码 0 表示通过。

## 图形界面

Windows 双击 Start-AICR.cmd，或在工具目录执行 `node review/ui.mjs`，浏览器访问 http://127.0.0.1:4317 。仅监听本机，使用期间保留终端窗口。关闭服务窗口即可停止。

点击「查看示例报告」可离线体验筛选和评分。进入「代码评审」选择文件夹直接评审，不需要 Git 或编译器。若要比较版本，点击「Git 提交对比」，默认检查最近一次提交。全量模式会发送整个提交中的文件内容。参见[本地评审和 CI/CD 入门](../README.md)。请先确认模型使用权限与 CLI 登录状态。真实报告提供行号和文字建议，示例中的红绿代码对比仅用于演示。

在“评审记录”切换当前会话的报告。刷新或关闭页面前请导出 JSON，页面不保存历史。规则库为只读视图，验收流程不调用 GitLab API。不要把本机服务代理到公网。

把本目录作为 GitLab 项目起点。已有项目请合并现有 CI、CODEOWNERS 和 AGENTS.md，保留原有检查。工具只评审已提交的文本，不覆盖未提交内容或完整调用链。

## 本地试跑

需要 Node.js 22 或 24 和 Git。离线命令不调用模型。

```sh
node review/review.mjs --check
node --test review/test.mjs
node review/review.mjs --demo
```

最后一条使用预设发现，预期退出码 1。查看 .aicr/report.md。每次评审都会覆盖该目录中的报告。

真实评审需要已登录且支持脚本所用选项的 Codex CLI。仅对获准发给模型的代码运行，每次会启动三个独立会话。先确认 codex login status，再在有提交的仓库执行下列命令。将 origin/main 替换为目标分支。

```sh
node review/review.mjs "$(git merge-base origin/main HEAD)" HEAD
```

## 1. 维护判定标准

review/rules/*.json 中每条规则包含唯一 id、角色 role、等级 level 和可验证的 check。AGENTS.md 指引 Codex 编写代码时使用同一套标准。把确认的漏报、误报和回归填入 review/feedback.md，再让 Codex 按 AGENTS.md 复盘，提交独立规则 MR。建议用历史修复前后的两份补丁回放，检查漏报是否消失、正常实现是否误报。规则变更由人审核。

## 2. 并行评审与评分

correctness、security、testing 各自读取同一补丁和本角色规则。汇总器校验规则归属及行号，按规则、路径、行号合并。默认从 100 分起扣，P0、P1、P2、P3 分别扣 100、30、10、3 分，最低 0 分。出现 P0/P1 或低于 80 分即阻断。分数仅反映命中的规则。

退出码 0 表示自动评审通过，1 表示风险阻断，2 表示未完成。单个角色超时、输出无效、空补丁、超过 80000 字节或存在无法定位的文件都会阻断。拆分过大的 MR，对非文本改动另行制定审批策略。删除以最近的新版行号或第 1 行标记，已删除文件可能只能在报告里查看。

产物包括 Markdown 摘要、JSON 详情和 GitLab Code Quality 格式的 quality.json。报告可能包含内部信息，限制下载权限。当前模板只在 MR 运行，未生成目标分支基线，行内展示取决于 GitLab 配置，优先查看报告。

## 3. GitLab 验收配置

1. 用真实目录和组替换 .gitlab/CODEOWNERS 及 .gitlab-ci.yml 中的 api、web 和 @example。每个模块使用独立分区、changes 条件和受保护环境。当前示例额外要求维护者每次确认，覆盖未归类文件。跨模块 MR 要完成所有命中任务。
2. 在 verify 加入项目的构建、静态检查和业务测试。目前仅测试评审工具。为 aicr-isolated 标签配置隔离的 Linux Runner，使用预装 Git、Node 和 Codex CLI 的镜像替换 aicr 作业继承的默认 Node 镜像。默认镜像没有 Codex。使用受控的模型认证，禁止将长期密钥提供给可由 MR 修改的脚本。生产使用前将评审脚本、规则和 CI 门禁固定到可信版本或独立受控项目，隔离不受信任的 MR。只读参数约束模型工具，不保护 CI 脚本本身。
3. 保护目标分支，禁止直接推送，启用流水线必须成功、Code Owner 必审、提交更新清除批准、禁止作者自行批准和 MR 内修改审批规则。确认各组有可审批成员。
4. 把 review/api、review/web、review/maintainer 分别设置为受保护环境，仅对应组可执行。signoff 使用 GitLab 环境权限做人工确认，脚本仅记录确认人和提交，不部署。若未保护环境，手动按钮无法验证负责人身份。确认 GitLab 版本和许可支持相关能力。
5. 自动检查通过后，负责人阅读当前 SHA 的报告，在 MR 中批准并执行对应手动任务。GitLab 原生批准可能提前发生，后置手动任务确保自动检查后仍有人确认。合并前核对最新 SHA、全部必需批准和流水线状态。可用一个同时改 api/ 与 web/ 的测试 MR 验证缺任一确认都无法合并。
