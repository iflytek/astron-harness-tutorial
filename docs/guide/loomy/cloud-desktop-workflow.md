# 从 AstronClaw 到 Loomy：在本地交付市场简报

本练习用一个市场简报串起三步：AstronClaw 汇总公开资料，Loomy 在指定工作区预览并生成 Markdown，终端核对输入和改动。准备 Python 3.10+、Git，以及已登录的 AstronClaw 和 Loomy。首次练习使用仓库里的示例报告和一个独立工作目录。

## 云端整理资料

在 [AstronClaw](https://www.xfyun.cn/doc/spark/Agent-AstronClaw使用指南.html) 发起任务，例如：

> 查找两到三条近期公开的行业数据。每条写清观察到的事实、统计日期和适用范围，并附原始 HTTPS 链接。仅输出 JSON，顶层包含 title 和 findings，每条 finding 只含 claim 和 source_url。缺数据时请在 claim 中写明，保留可核对的来源。

检查每条事实与链接，再将 JSON 保存为 `report.json`，放到 Loomy 已授权的练习目录。也可从已配置的 [Wow 聊天渠道](https://loomy.xunfei.cn/docs/user-guide/wow) 发起后续任务，在桌面端核对并保存 JSON。若渠道不支持相应附件，就在桌面直接保存。远程操作期间保持电脑开机、Loomy 运行且网络在线。消息或文件是本练习的交接方式，执行结果可从桌面任务中核对。

## 桌面预览和交付

复制 [示例目录](https://github.com/iflytek/astron-harness-tutorial/tree/main/examples/cloud-desktop) 到独立工作区。它包含可直接运行的示例 JSON 和渲染脚本。在 Loomy 选择该工作区，请它先检查两个固定文件，接着运行预览，展示目标路径、输入 SHA-256 和报告正文。确认后把预览中的 SHA-256 填入写入命令，最后运行校验。终端也可执行同一组操作：

```sh
python report.py inspect
python report.py preview
python report.py write --expect-sha256 "从预览复制SHA-256"
python report.py check
```

如需走 MCP，在桌面端按 [工具箱配置指南](./toolbox) 注册本地 stdio 服务。运行 `python -m pip install -r requirements.txt` 后，将 `command` 设为该 Python 解释器的绝对路径，`args` 依次填入 `mcp_server.py` 和练习工作区的绝对路径。预览工具返回正文和输入摘要，写入工具要求该摘要，校验工具返回输出是否与输入一致。打开 `market-report.md` 检查条目和链接，也可以把审核后的正文粘贴到 Word 并保存。

## 在终端审核修改

在独立练习目录运行 `git init`、`git add report.json` 和 `git commit -m "Record source report"` 建立基线。让 AstronClaw 根据你分享的 JSON 提出仅修改 `report.json` 的统一 diff。保存为 `improve.patch`，在终端审阅后执行：

```sh
git apply --check --include=report.json improve.patch
git apply --include=report.json improve.patch
git diff -- report.json
python report.py preview
```

将旧版简报归档到一个未使用的文件名，按新预览的摘要生成和校验新版本。补丁校验失败时，把 Git 报错和允许分享的当前 JSON 摘要交给 AstronClaw，修正后重新预览。写入时若输入已变更、JSON 无效或目标文件已存在，脚本会退出并给出原因。只分享必要的状态、错误和已授权的字段。

在 Bash 或 Zsh 中可为当前工作区配置 `alias market-preview='python report.py preview'`。PowerShell 可定义 `function market-preview { python report.py preview }`。两个命令都在本地运行练习脚本。

## 让桌面搭子简洁反馈

在 [Loomy 自定义搭子](./companions) 的人设里加入：「先报执行结果，再给文件名和下一步。失败时只给必要错误和修复建议。写入前展示目标文件与 SHA-256，等待确认。」对同一个报告分别以默认和精简人设运行预览，记录完成时长及运行界面可见的 token 使用量，并检查来源链接和写入确认是否仍齐全。
