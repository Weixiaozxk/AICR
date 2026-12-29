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

## 评审自己的项目

1. 安装 Git 与 Codex CLI，确认命令行能运行 `git --version` 和 `codex login status`。
2. 点击「新建评审」，填写可信仓库的绝对路径、目标分支和待审分支，例如 `origin/main` 与 `HEAD`。
3. 确认有权将补丁发送给模型，再开始评审。工具使用两个版本的共同祖先作为起点，忽略未提交的改动。每次真实评审启动三个会话，可能产生费用。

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
