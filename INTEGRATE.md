# 《钉爆霓虹球》合并说明

本地分支 `add/neon-core-pin` 基于 `main` 的 `1df2d13`。收藏从 **34 件增至 35 件**，Play 从 7 件增至 8 件。原有 34 个作品的目录、编号、目录数据和精选列表保持不变。

## 试玩

- 在仓库根目录运行 `python3 serve.py`，打开[作品页](http://127.0.0.1:8000/#work/neon-core-pin)，也可以在画廊筛选 Play 后选择第 35 件作品。
- 断网时直接打开 [works/neon-core-pin/index.html](works/neon-core-pin/index.html)。单独复制这一个文件也能玩。
- 点击、轻触或按空格、↑、W 发射。前五针会自动避让，之后发射台变红时要等空隙。第一关钉满 12 针即可过关。撞针或撞刺后点击「再来一局」，或按回车、空格重开。

## 改动

- 在 [catalog.mjs](catalog.mjs) 末尾登记 Neon Core Pin · 钉爆霓虹球。新增可选的 `portrait` 静帧键，供 [播放器](app.mjs) 启动时展示竖屏画面。[样式](style.css) 将游戏和说明在桌面并排展示，窄屏优先显示游戏。
- 沿用源游戏的 Canvas 绘制、命中判定、关卡和 Web Audio 音效。补充内联图标、画布键盘焦点和快捷键说明。点击或重开后可直接改用键盘。Performance 开关通过 `?quality=low` 将画布像素比上限从 2.5 降到 1。
- 用游戏内的标题、水晶和城市背景排成横版[海报](works/neon-core-pin/previews/poster.webp)，录制 [7 秒静音预览](works/neon-core-pin/previews/preview.mp4)。作品页另有开局、七连击和第二关三张竖屏游戏截图。
- 同步更新首页、About、分享元数据、[README](README.md)、[总览图](docs/contact-sheet.jpg)、[分享图](docs/og.jpg) 和[链接检查](scripts/check-links.mjs)。保留原合集短片。两份 GitHub 实现的参考点见 [REFERENCES.md](REFERENCES.md)。

## 无头 Chrome 截图

| 画面 | 图片像素 | 检查重点 |
| --- | --- | --- |
| [完整画廊](review-shots/gallery.jpg) | 1440 × 4958 | 首页计数、全部 35 张卡片与末行顺序 |
| [Play 筛选](review-shots/gallery-play.jpg) | 1680 × 876 | 8 张游戏卡片，第 35 件在右下角 |
| [桌面作品页](review-shots/work.png) | 1440 × 1058 | 竖屏开局、操作说明、四张静帧 |
| [手机作品页](review-shots/work-mobile.png) | 780 × 1688 | 390 × 844 模拟触屏，已钉入 7 针 |
| [离线结算](review-shots/offline-retry.png) | 864 × 1536 | 本地文件进入第二关，撞刺后可立即重开 |

## 验证

本次检查了 1,115 个本地引用和 663 个 HTTP 资源，错误数为 0。运行本地服务器后可在另一个终端复查链接。

```sh
node scripts/check-links.mjs
node scripts/check-links.mjs http://127.0.0.1:8000/
```

- 对照基线检查了前 34 项及其生成的地址。无头 Chrome 157 在减少动态效果模式下遍历 35 个作品页，验证上一件、下一件和首尾切换。另实测 Solar Drift 能进入比赛。
- 实测画廊筛选、列表切换、悬停播放、静帧放大、返回画廊、全屏和独立打开。键盘可用 Tab 进入画布。模拟两倍像素比时，切换 Performance 后画布宽度从 696 像素降到 348 像素。
- 断网直接打开 HTML，在 390 × 844、375 × 667、343 × 436、343 × 300、370 × 442、432 × 768 和 320 × 568 下验证前五针得 70 分、撞针、结算和重开。其中 320 × 568 一组禁用存储和音频。均无外部请求或脚本报错。
- 另用固定时间步长和随机种子回放触屏输入，第一关钉满 12 针，第二关撞上红色尖刺。回车重开并刷新后，最高分和静音偏好仍保留。

## 遗留问题

本地验证未发现阻塞合并的问题。手机测试使用 Chrome 模拟触屏，尚未在真机上确认刘海安全区、首次触摸出声和长时间运行的帧率。原有作品做了目录、资源和导航检查，未逐一完整试玩。
