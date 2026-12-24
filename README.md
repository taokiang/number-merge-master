# 数字合成大师

项目名 `number-merge-master`，面向微信小游戏的原创数字合成游戏。小程序名称定为「数字叠叠升」（待平台查重；首页标题素材已同步替换）。

- **[《数字合成大师》微信小游戏策划案 v1.0](docs/game-design.md)**（当前评审稿）
- [早期玩法调研与原型提案](docs/rules.md)
- `src/` 存放后续代码

- [Merge Number Puzzle 2.0.36 实包规则分析](docs/rea-2.0.36.md)

## 开发跟进

- [开发进度与下一任务](docs/progress.md)
- [游戏规则边界与验收基线](docs/rule-boundaries.md)

- [实施计划与发布检查](docs/implementation-plan.md)
- [技术方案与测试设计](docs/technical-design.md)
- [UI 素材索引](docs/ui/assets.md)
- [D1-05 验证记录（测试号通过）](docs/verification/d105.md)
- [AppID 申请与接入清单](docs/appid-application.md)

## 本地开发

使用 Node.js 22.13.0（见 .nvmrc）和 npm。在项目根目录执行：

~~~sh
npm ci
npm run verify
~~~

- `npm run typecheck` 分别严格检查游戏和测试。
- `npm run build` 先检查类型，再生成 dist/game.js、game.json、project.config.json，最后打印 dist 本地包体统计（未压缩磁盘字节，不代表微信上传包大小）。
- `npm test` 运行 Vitest。构建后执行 `npm run smoke` 在模拟微信环境检查产物。以上步骤均包含在 `npm run verify` 中。
- `npm run simulate -- --seeds=1000 --out=docs/verification/d5-simulation.json` 运行随机/合成/规划三类机器人（另含禁用调序对照）批量模拟并写入结果。

微信开发者工具选择导入 **dist/**。根目录 project.config.json 当前填写的是正式小游戏 AppID `wx1b7911f6e06f9d57`（D1–D5 开发期的测试号 `wx5b594433109930e0` 记录保留在验证文档中）；也可在构建前设置环境变量 `WECHAT_APPID` 临时覆盖。占位值 `touristappid` 会被工具判为 invalid appid，无法预览。不要填写 AppSecret。直接修改 dist 内的生成文件会被下次构建覆盖，开发者工具写回的配置字段也会被重新构建恢复。正式号申请与接入步骤见 [AppID 申请与接入清单](docs/appid-application.md)。

当前版本已实现首页、首次教学与重看、对局（拖动预览/连锁/补行/调序/危险警报/一次复活）、暂停、设置、结算、本地存档与音效触感。运行 BOARD_PREVIEW=1 npm run verify 可在 work 下生成本地模拟预览。模拟测试不能代替微信开发者工具和真机验证。
