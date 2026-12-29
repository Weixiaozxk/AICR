# 参与贡献 · Contributing

请从 main 创建分支，描述问题、复现步骤和验证结果。提交前运行以下离线检查，无需模型账号。涉及用户操作的改动请同步更新中英文 README。

Branch from main. Describe the problem, reproduction steps and test results in your PR. Run the offline checks below. Keep both READMEs in sync for user-facing changes.

```sh
node review/review.mjs --check
node --test review/test.mjs
```

规则改动请单独提交，并附应报和不应报样例。请勿提交真实项目补丁、评审报告或密钥。

Submit rule changes separately with positive and negative examples. Exclude private patches, review reports and credentials.
