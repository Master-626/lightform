> 以下保留该作品单独接入时的记录，其中编号与总数以当时为准。合并后的编号见 [INTEGRATE.md](../../INTEGRATE.md)。

# Koi Nocturne · 接入说明

## 分支与编号

`add/koi-nocturne` 以本地 `main` 的 `1df2d13` 为基线。该版本有 34 件作品，原有顺序不变，Koi Nocturne 在本分支排 **第 35**，归入 Nature，也是第 5 个首页精选。

**合并时需要重新核对编号。** 《一锤定音》（anvil）和《钉爆霓虹球》（neon）各自在自己的分支使用了 35 号。两者都不在本分支的基线中，不要假设它们已经合入 `main`。如果之后与 anvil 或 neon 合并，按合并后实际的 [catalog.mjs](../../catalog.mjs) 顺序重新编号，保留每件作品的 slug 和深链接。

同步检查 [README](../../README.md) 图表、[首页](../../index.html) 文案和元数据、各作品页内的编号（含 [Koi 页眉](../../works/koi-nocturne/index.html)）、[链接检查](../../scripts/check-links.mjs) 的唯一作品数，以及精选列表长度。运行 `node scripts/media.mjs --covers` 重建总览和分享图，复核变动的海报，并重拍带编号的截图。

## 概念与操作

两条长鳍锦鲤绕着水中倒影游动。点水落下一颗光珠，拖动可引导双鱼。靠岸时，涟漪留在落指处，光珠随水流向池内漂移。松手后双鱼靠近，第二圈水纹和沿鳞片传向尾鳍的亮光提示投喂完成。

用 `python3 serve.py 8000` 从仓库根目录启动，打开 [画廊详情](http://127.0.0.1:8000/#work/koi-nocturne)、[独立作品](http://127.0.0.1:8000/works/koi-nocturne/) 或 [性能模式](http://127.0.0.1:8000/works/koi-nocturne/?quality=low)。页面、着色器和字体均来自仓库。

| 操作 | 效果 |
| --- | --- |
| 点击、轻触或按 Enter | 在落点投喂，Enter 在池心投喂 |
| 按住拖动 | 引导双鱼并划出金色波纹 |
| 三个色钮或 1–3 | 朱红、月蓝、藤紫三种配色 |
| 播放按钮或空格 | 暂停或继续。系统偏好减少动态效果时，初始为静止画面 |
| 相机按钮或 S | 以所选画质的原始预算导出不含界面的 PNG |
| H | 隐藏或显示界面 |

## 实现与参考

- [运动与渲染](../../works/koi-nocturne/renderer.js) 为每条鱼采样 256 个脊线点，刚性头部与逐段滞后的长尾共同完成转弯。[鱼体着色](../../works/koi-nocturne/koi.js) 通过曲面法线、交错鳞片、半透明鳍条和光珠近场照明表现材质。
- [水面](../../works/koi-nocturne/pond.js) 以半宽半高绘制池底，用五级降采样扩散亮部。最多八组波纹的斜率同时驱动折射和月光高光。[金屑与落花](../../works/koi-nocturne/motes.js) 由点图元生成，投喂的亮光会同时点亮鳍边的金屑。
- 参考了 [Koi no Yume 的转弯限制](https://github.com/sloemo01/koi-no-yume/blob/main/src/fish.js)、[WebGL Water 的水面法线](https://github.com/evanw/webgl-water/blob/master/water.js) 和 [jQuery Ripples 的折射与高光](https://github.com/sirxemic/jquery.ripples/blob/master/src/main.js)。[完整参考与许可](../../works/koi-nocturne/REFERENCES.md) 逐项记录采用的思路。未引入外部源码、模型、贴图或录屏。

## 无头 Chrome 截图与预览

| 场景 | 视口与截图 |
| --- | --- |
| [桌面 · 朱红双鲤](../../review-shots/koi-nocturne-desktop.png) | 1920 × 1080，DPR 1 |
| [手机 · 竖屏巡游](../../review-shots/koi-nocturne-mobile.png) | 390 × 844，DPR 2，输出 780 × 1688 |
| [手机 · 藤紫触控拖动](../../review-shots/koi-nocturne-touch.png) | 同一手机视口，切换色钮后通过触控拖到池心 |

截图使用 Chrome 的 WebGL 2 渲染结果，控制动画帧时间以固定构图。[海报](../../works/koi-nocturne/previews/poster.webp) 和四张 1920 × 1080 静帧来自同一场景。[无声预览](../../works/koi-nocturne/previews/preview.mp4) 含点击和拖动，H.264，960 × 540，24 帧/秒，8 秒，约 3.7 MB。[总览图](../../docs/contact-sheet.jpg) 和 [分享图](../../docs/og.jpg) 已更新，原合集短片保持原样。

## 性能与验证

默认画质最多约 207 万像素，支持时使用 RGBA16F。性能模式使用 RGBA8、较稀疏的鱼体网格和较少的粒子，最多约 40 万像素。每轮跳过前 4 帧，再测 24 个帧间隔。平均超过 50 毫秒时按耗时降低预算，默认和性能模式分别降至最低约 39 万和 21 万像素。小视口不会被强行放大。切到后台时停止动画。

在无头 Chrome 157 的 SwiftShader 软件渲染环境中，用正常动画时钟观察 84 次帧回调，下表取最后 20 个间隔的平均帧率。两组测试均为空闲巡游，截图与录制另行进行。

| CSS 视口 | 默认画质，调整后 | 性能模式，调整后 |
| --- | --- | --- |
| 1280 × 720，DPR 1 | 833 × 468，约 12 帧/秒 | 640 × 360，约 21 帧/秒 |
| 390 × 844，DPR 2 | 425 × 919，约 13 帧/秒 | 329 × 712，约 22 帧/秒 |

在仓库根目录运行 `node scripts/check-links.mjs`。服务启动后再运行 `node scripts/check-links.mjs http://127.0.0.1:8000/`，检查本地 HTTP 响应和脚本 MIME 类型。

与基线相比，原有 34 件作品的目录数据、顺序和作品文件均未改变。本地检查覆盖 1,119 个引用和 668 项 HTTP 请求，均无错误。35 张海报和 146 张静帧均可解码，35 个预览文件均含视频流。

在无头 Chrome 中检查了 35 件作品的详情入口、前后导航和静帧链接，并从画廊以性能模式逐件启动，确认画布均有绘制。Koi 单独验证了精选、悬停播放、筛选、画质切换、鼠标与触控拖动、横竖屏、暂停、换色、导出、减少动态效果、WebGL 上下文恢复和无 WebGL 2 时的静帧回退。

## 遗留问题

- 手机测试使用 Chrome 触控模拟，尚未覆盖真机 GPU、移动 Safari 和长时间运行时的发热降频。软件渲染下默认画质帧率偏低，可切换 Performance。
- 交互依赖 WebGL 2。缺少浮点颜色缓冲扩展时仍可使用 RGBA8，亮部层次会减少。WebGL 2 完全不可用时显示静帧和提示。
