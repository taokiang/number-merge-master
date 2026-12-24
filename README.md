# 数字合成大师

项目名 `number-merge-master`，面向微信小游戏的原创数字合成游戏。名称暂定，未核验微信注册可用性。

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

## 本地开发

使用 Node.js 22.13.0（见 .nvmrc）和 npm。在项目根目录执行：

~~~sh
npm ci
npm run verify
~~~

- `npm run typecheck` 分别严格检查游戏和测试。
- `npm run build` 先检查类型，再生成 dist/game.js、game.json、project.config.json。
- `npm test` 运行 Vitest。构建后执行 `npm run smoke` 在模拟微信环境检查产物。以上步骤均包含在 `npm run verify` 中。

微信开发者工具选择导入 **dist/**。根目录 project.config.json 是模板，默认使用占位值 touristappid。使用正式项目时，构建前设置环境变量 `WECHAT_APPID` 为本项目的小游戏 AppID，重新构建即可。不要填写 AppSecret。直接修改 dist 内的生成文件会被下次构建覆盖。

当前展示可点选的教学初盘。运行 BOARD_PREVIEW=1 npm run verify 可在 work 下生成本地模拟预览。模拟测试不能代替微信开发者工具和真机验证。
