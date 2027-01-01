> 以下保留该作品单独接入时的记录，其中编号与总数以当时为准。合并后的编号见 [INTEGRATE.md](../../INTEGRATE.md)。

# 《一锤定音》接入记录

本地分支 `add/anvil-forge` 基于 `main` 的 `1df2d13`。作品总数从 **34 增至 35**，Play 分类从 **7 增至 8**。新作排在第 35 位，原 34 个目录、作品顺序、元数据和首页精选均保持原样。

## 试玩

在仓库根目录运行 `python3 serve.py 8795`，打开[本地画廊](http://127.0.0.1:8795/#gallery)并选择 Play，或[直接进入第 35 件作品](http://127.0.0.1:8795/#work/anvil-forge)。离线时可单独复制并打开 [works/anvil-forge/index.html](../../works/anvil-forge/index.html)。

白菱标滑入金框时点按，越靠近中心得分越高。蓝框出现后注意回弹。碎刃或熄火后再点一次即可重开。点击游戏区后也可以用空格、回车或 ↓ 落锤和重开，用 M 切换音效。

## 改动

- [catalog.mjs](../../catalog.mjs) 末尾新增双语条目和 `portrait` 标记。[app.mjs](../../app.mjs) 和 [style.css](../../style.css) 只对带标记的作品启用竖屏布局。桌面把说明和剧照放在右侧，短屏按可用高度调整游戏区。
- 游戏保留原有锻造判定、Canvas 画面、内嵌题字、合成音效和本地存档。接入时补了内嵌图标和点击后的键盘焦点处理。Performance 开启时，`?quality=low` 把画布像素比上限从 2.5 降到 1。
- [海报](../../works/anvil-forge/previews/poster.webp)和[静音预览](../../works/anvil-forge/previews/preview.mp4)取自游戏在 Chrome 中绘制的锤砧场景。四张剧照包括一张横版封面和三张竖屏实录。GitHub 同类实现及参考点见 [REFERENCES.md](../../REFERENCES.md)，没有引入第三方游戏代码或素材。
- [README](../../README.md)、首页说明与元数据、About、链接检查器、[作品总览图](../../docs/contact-sheet.jpg)和[分享图](../../docs/og.jpg)均已更新为 35。原始 16 件作品的回顾短片保持不变。

## 无头 Chrome 截图

使用 Google Chrome 157.0.8103.78。手机视口为 390 × 844，设备像素比为 2。

| 截图 | 核对内容 |
| --- | --- |
| [完整画廊](../../review-shots/gallery-all.jpg) | 首页计数、35 张卡片和末行顺序 |
| [Play 分类](../../review-shots/gallery.png) | 8 个可玩作品与第 35 号海报 |
| [桌面作品页](../../review-shots/anvil-forge.png) | 35 / 35、竖屏游戏、操作说明和四张剧照 |
| [手机作品页](../../review-shots/anvil-forge-mobile.png) | 竖屏开局与完整详情页 |
| [离线双响](../../review-shots/offline-double.png) | 七次完美命中，得分 3050 |
| [离线结算](../../review-shots/offline-result.png) | 偏晚落锤、失误距离、成绩和重开按钮 |

## 合并前验证

在本地服务运行时执行以下检查。

```sh
node scripts/check-links.mjs
node scripts/check-links.mjs http://127.0.0.1:8795/
git diff --check main
```

- 1,105 处本地引用和 663 次 HTTP 检查均通过，错误数为 0。
- 比对基线后确认前 34 条目录数据完全一致。35 个作品目录、画廊条目及 README 编号一一对应。
- 在减少动态效果模式下逐一检查 35 个详情页的标题、导航、启动按钮和独立入口。另测网格与列表切换、悬停短片、放大剧照、全屏、性能开关和返回画廊。在 Ferrofluid Crown、Anvil Spark Forge 和 Alpenglow 之间切换时布局正确，Solar Drift 可以开跑。
- 在画廊内用鼠标和键盘、在断网的独立 HTML 中用模拟触控分别完成七连击、双响、碎刃与重开。重载后最高分和静音偏好保留。离线另测了前五锤保护和熄火，未发出 HTTP 请求。上述操作没有未捕获异常或控制台错误。

## 遗留问题

未发现阻塞合并的问题。移动端验证使用 Chrome 模拟，尚未在真机上确认安全区、振动、声音延迟和低端设备帧率。已有作品的逐项检查覆盖画廊和入口，未逐一试玩全部关卡或场景。
