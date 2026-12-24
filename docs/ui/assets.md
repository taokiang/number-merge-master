# 数字合成大师 · UI 素材索引

[素材目录](../../assets/ui/) · [尺寸与通道清单](assets.csv) · [独立背景](../../assets/ui/backgrounds/gradient.png)

![69 个前景组件](assets-preview.png)

依据八张扁平效果图分离和补绘。原图没有独立图层，背景遮挡区、无字底板、高阶数字和缺少的开关状态按同一风格重新生成。并非逐像素复原。文件名均相对于 assets/ui，使用 PNG。整套约 11 MB，保留为美术源图，发布前按实际显示尺寸压缩并测试。

| 目录 | 数量 | 用途 |
|---|---:|---|
| backgrounds | 1 | gradient 竖屏等比铺满，裁切两侧或上下，不拉伸 |
| home | 2 | title 标题与 merge 合成示意，独立居中 |
| tiles | 21 | tile-01 至 tile-21，224 × 224，数字已印在方块上。预览行复用缩小版 |
| board | 6 | tray 棋盘底板，empty 空格，focus 引导金框，danger 单格斜纹，stripe 整行斜纹，alert 警报横条 |
| buttons | 10 | primary 绿色、secondary 蓝色，switch-on/off 滑动开关，sound、music、vibration 各有 on/off 圆形按钮 |
| icons | 20 | 计分、导航、设置、手势、调序、警示、复活与粒子 |
| panels | 6 | dialog 弹窗、inset 内板、score 分数条、label 标签、info 信息条、tutorial 引导气泡 |
| badges | 4 | results 结算、pause 暂停、settings 设置、revive 复活 |

## 页面组合

1. 首页使用 home 两图、gear、trophy、play、help 和两种按钮底。
2. 对局使用 score、star、trophy、pause。tray 中铺 5 列 7 行 empty，再叠数字牌。下一行复用 5 张小牌，调序按钮配 reorder。
3. 结算使用 dialog、results、inset、label 和主次按钮。成绩实时排版。
4. 暂停使用 pause 徽章与三对圆形音效、音乐、触感按钮。可搭配 play、restart、home。
5. 设置使用 settings、close、sound、music、vibration、sparkle、book 和两种滑动开关。
6. 教学用 tutorial 气泡、focus、hand 和 arrow 标出目标，复制两份金框分别包住起点与终点。
7. 危险时用 alert、warning 及时间文本。顶行选用五个 danger 或单条 stripe，置于数字下方。
8. 复活使用 revive 徽章。示意区复用现有棋盘数字，叠加 particles、sparkle，突出将清除的两行。

## 适配说明

按钮、面板、时间和分数条均不带文案，文字与动态值单独排版。长胶囊保留两端，中间横向拉伸。弹窗建议九宫格拉伸，固定四角。棋盘底板可调低不透明度透出背景。暂停遮罩、背景模糊、按压反馈和粒子运动由后续界面实现。原始效果图用于核对布局，不随游戏打包。
