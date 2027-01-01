# Lightform 三件新作品整合说明

本分支在原有 34 件作品之后加入：

- 35：《一锤定音》Anvil Spark Forge
- 36：《钉爆霓虹球》Neon Core Pin
- 37：《鲤鱼夜曲》Koi Nocturne

各作品单独验收时的记录（其中的编号和总数是当时的记录）：

- [一锤定音](docs/integration/anvil-forge.md)
- [钉爆霓虹球](docs/integration/neon-core-pin.md)
- [鲤鱼夜曲](docs/integration/koi-nocturne.md)

## 合并后的验证

- 1,209 个本地引用和 703 次本地 HTTP 检查均为 0 错误。
- 原有 34 件作品的文件、目录数据和顺序保持不变。两款竖屏游戏统一使用 `portrait` 指定加载时显示的静帧。
- 无头 Chrome 中依次打开了全部 37 件作品的详情页；三件新作品还在 390 × 844 模拟手机视口中检查，无页面报错或横向溢出。
- 总览图和分享图已更新为 37 件作品。

合并后的截图：

- 一锤定音：[桌面](review-shots/combined-anvil-forge.jpg)，[手机](review-shots/combined-anvil-forge-mobile.jpg)
- 钉爆霓虹球：[桌面](review-shots/combined-neon-core-pin.jpg)，[手机](review-shots/combined-neon-core-pin-mobile.jpg)
- 鲤鱼夜曲：[桌面](review-shots/combined-koi-nocturne.jpg)，[手机](review-shots/combined-koi-nocturne-mobile.jpg)
