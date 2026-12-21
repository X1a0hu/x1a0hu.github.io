# HULAB · 个人空间

双击 `index.html` 即可打开。五个页面共用原生 HTML、CSS 和经典脚本，无需安装依赖或运行构建。要测试 HTTP 访问时，可在项目根目录运行 `python -m http.server 4173`，打开 `http://localhost:4173/`。

首页只显示一屏。用鼠标或手指点击、拖动人像或英文标题，光照到的地方会浮现 ASCII 字符。两处都只使用 `x1a0hu` 这六个字符。标题里的小字符沿字母笔画排列，随光影改变颜色和密度。松开后光迹淡去，标题恢复原来的像素字。悬停不会点亮页面。键盘用户可以用 Tab 聚焦背景，按回车或空格点亮人像。

点击「浏览收藏」会在同一页切换到 `#collection`，首次打开时才加载唱片和演出海报。在收藏里可以滚动浏览，点击「返回首页」或使用浏览器后退可回到人像首页。直接打开 `index.html#collection` 也可以进入收藏。

## 替换首页人像

人物剪影来自 `assets/portrait.svg`。要换图，把本地图片放进 `assets/`，在 `index.html` 的 `.portrait img` 上修改 `src`。建议用 16∶9 的透明背景图片，原图为 1600 × 900。手机会裁掉画面两侧。

原图的脸部中心约在图片宽度的 49%、高度的 38%。如果换图后人物位置变化，可在 `styles/home.css` 的 `.portrait::after` 调整静态高光，再在 `scripts/portrait.js` 的 `samplePortrait()` 对齐键盘落点和字符亮度。鼠标和触屏始终按实际落点绘制。

## 更新内容

- `site.config.js` 管理站名、笔记和关于正文、GitHub 地址。首屏账号来自 `shelf.config.js` 的 `handle`，英文标题在 `index.html` 的 `#site-title`。修改后，同步检查各 HTML 的静态回退文案和搜索引擎描述。
- `shelf.config.js` 管理实体唱片、演出票根、单曲、电影、书籍和剧集。向对应分类的 `items` 数组末尾追加记录即可保留旧链接。收藏概览和书影音页按日期倒序展示演出，其他分类按配置顺序展示。空分类会自动隐藏，补入条目后会重新显示。
- 新增实体唱片时把封面放进 `covers/`，在 `formats` 中只填实际持有的版本，例如 `['cd', 'white-vinyl']`。一个条目拥有多种载体时，馆藏总数只计一次。没有匹配载体的展示方式自动隐藏。
- 演出海报和实拍票根放在 `tickets/`。`cover` 指向海报，`photo` 可选，`date` 使用 `YYYY.MM.DD`，同月多日活动可写成 `2023.09.16–17`，`year` 用于筛选。单曲、电影、书籍和剧集按 `era` 筛选，`year` 仍表示发行或出版年份。
- 本地资源路径以页面所在目录为起点，文件名需区分大小写。部分封面使用外链，加载失败时显示本地生成的占位图。没有填写封面地址时，程序会按标题向 iTunes 或 TVmaze 查询，并在浏览器本地缓存结果。所有公开配置均可被访问，发布前请检查票号、照片等内容。

## 首页像素字体

首页、同页收藏和弹窗使用本地的 Geist Pixel Grid 和 Unifont。Unifont 只打包了可打印的 ASCII 字符和当前文案涉及的字。添加生僻字或新文案后，若发现个别字显示为系统字体，可下载 [Unifont 18.0.02](https://unifoundry.com/pub/unifont/unifont-18.0.02/font-builds/unifont-18.0.02.otf)，在项目根目录运行以下命令，将 `字体路径` 换成下载文件的路径。

```sh
uv run --no-project --with 'fonttools[woff]==4.69.1' pyftsubset "字体路径" --flavor=woff2 --output-file=assets/fonts/unifont-home.woff2 --unicodes=U+0020-007E --text-file=index.html --text-file=app.js --text-file=scripts/site.js --text-file=site.config.js --text-file=shelf.config.js
```

## 页面与脚本

| 文件 | 职责 |
| --- | --- |
| `styles.css`、`scripts/site.js`、`scripts/icons.js`、`scripts/theme.js` | 通用字体、导航、弹窗、图标和五个页面共用的主题偏好 |
| `index.html`、`styles/home.css`、`app.js` | 单屏首页与收藏概览的切换、唱片卷轴、现场列表和分类入口，封面在靠近可见区域时加载 |
| `assets/portrait.svg`、`scripts/portrait.js` | 首屏人像和点击触发的 ASCII 光影。光迹消失后停止绘制，切到后台、离开首屏或打开弹窗时清空。系统开启减少动态效果时，点击会短暂显示静态字符 |
| `shelf.html`、`shelf.css`、`shelf.js` | 分类、搜索、展示方式、选中作品与浏览历史 |
| `scripts/shelf/model.js` | 载体匹配、年份筛选、搜索和 URL 状态 |
| `scripts/shelf/media.js`、`stage.js`、`tickets.js`、`export.js` | 同一目录下分别处理封面、展架、票根和 PNG 导出 |
| `styles/media.css`、`styles/tickets.css` | 各载体和票面样式 |
| `notes.html`、`about.html`、`404.html` | 可单独打开的页面。笔记和关于保留无脚本正文 |

## 链接与导出

`shelf.html?kind=tickets` 直达演出票根。`shelf.html?kind=albums&look=covers` 展示所有载体的唱片。`shelf.html?kind=albums&item=0` 打开配置中的第一张专辑。`item` 是从零开始的分类内序号，调整数组顺序会改变旧链接的指向。`look`、`filter`、`q` 分别表示展示方式、载体或年份、搜索词。网站使用查询参数记录状态，双击 HTML 时后续选择记在 `#shelf?…` 中，以兼容本地文件访问限制。

下载按钮按当前筛选结果生成排架样式的 PNG。切换主题会改变导出底色。主题偏好保存在浏览器的 `hulab.theme` 中。

## 检查与发布

在根目录使用 Node.js 22 或更高版本运行检查，无需 `npm install`。

```sh
node --test tests/*.test.cjs
```

`tests/static.test.cjs` 检查本地链接、资源、脚本语法和配置，`tests/shelf.test.cjs` 检查筛选与链接恢复。推送至 `main` 或手动运行 `.github/workflows/pages.yml` 会先打包公开文件，用 `HULAB_SITE_ROOT=_site` 检查待上传目录，通过后发布至 GitHub Pages。新增资源建议放入已有的公开目录。

可选的浏览器检查使用 `npm install --no-save --package-lock=false playwright-core@1.59.1` 和 `npx playwright-core install chromium` 准备环境。使用本机已有的 Chromium 时，可直接将 `CHROMIUM_PATH` 设为可执行文件路径。运行 `node tools/check-home.cjs` 检查首页单屏布局、光标、收藏切换、浏览器历史、弹窗焦点和全部唱片入口，并验证 ASCII 光影的点击落点、标题笔画、双向拖动、淡出、键盘操作和减少动态效果偏好。同样支持 `HULAB_SITE_ROOT`。

第三方授权见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
