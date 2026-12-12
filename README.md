# HULAB · 个人空间

双击 `index.html` 即可打开。五个页面共用原生 HTML、CSS 和经典脚本，无需安装依赖或运行构建。要测试 HTTP 访问时，可在项目根目录运行 `python -m http.server 4173`，打开 `http://localhost:4173/`。

## 更新内容

- `site.config.js` 管理站名、首页简介、笔记和关于正文、GitHub 地址。修改后，同步检查各 HTML 的静态回退文案和搜索引擎描述。
- `shelf.config.js` 管理实体唱片、演出票根、单曲、电影、书籍和剧集。向对应分类的 `items` 数组追加记录即可。首页会同步显示唱片、按日期倒序的演出和各分类数量。书影音页按配置顺序展示。
- 新增实体唱片时把封面放进 `covers/`，在 `formats` 中只填实际持有的版本，例如 `['cd', 'white-vinyl']`。一个条目拥有多种载体时，馆藏总数只计一次。没有匹配载体的展示方式自动隐藏。
- 演出海报和实拍票根放在 `tickets/`。`cover` 指向海报，`photo` 可选，`date` 使用 `YYYY.MM.DD`，`year` 用于筛选。单曲、电影、书籍和剧集按 `era` 筛选，`year` 仍表示发行或出版年份。
- 本地资源路径以页面所在目录为起点，文件名需区分大小写。部分封面使用外链，加载失败时显示本地生成的占位图。没有填写封面地址时，程序会按标题向 iTunes 或 TVmaze 查询，并在浏览器本地缓存结果。所有公开配置均可被访问，发布前请检查票号、照片等内容。

## 页面与脚本

| 文件 | 职责 |
| --- | --- |
| `styles.css`、`scripts/site.js`、`scripts/icons.js` | 通用字体、主题、导航、弹窗和图标 |
| `index.html`、`styles/home.css`、`app.js` | 首页唱片卷轴、现场列表和分类入口 |
| `scripts/darkroom.js`、`vendor/fluid.js` | 打开流体暗房时加载 WebGL，关闭或切到后台时暂停。系统开启减少动态效果时隐藏入口 |
| `shelf.html`、`shelf.css`、`shelf.js` | 分类、搜索、展示方式、选中作品与浏览历史 |
| `scripts/shelf/model.js` | 载体匹配、年份筛选、搜索和 URL 状态 |
| `scripts/shelf/media.js`、`stage.js`、`tickets.js`、`export.js` | 同一目录下分别处理封面、展架、票根和 PNG 导出 |
| `styles/media.css`、`styles/tickets.css` | 各载体和票面样式 |
| `notes.html`、`about.html`、`404.html` | 可单独打开的页面。笔记和关于保留无脚本正文 |

## 链接与导出

`shelf.html?kind=tickets` 直达演出票根。`shelf.html?kind=albums&item=0` 打开配置中的第一张专辑。`item` 是从零开始的分类内序号，调整数组顺序会改变旧链接的指向。`look`、`filter`、`q` 分别表示展示方式、载体或年份、搜索词。网站使用查询参数记录状态，双击 HTML 时后续选择记在 `#shelf?…` 中，以兼容本地文件访问限制。

下载按钮按当前筛选结果生成排架样式的 PNG。切换主题会改变导出底色。主题偏好保存在浏览器的 `hulab.theme` 中。

## 检查与发布

在根目录使用 Node.js 22 或更高版本运行检查，无需 `npm install`。

```sh
node --test tests/*.test.cjs
```

`tests/static.test.cjs` 检查本地链接、资源、脚本语法和配置，`tests/shelf.test.cjs` 检查筛选与链接恢复。推送至 `main` 或手动运行 `.github/workflows/pages.yml` 会先打包公开文件，用 `HULAB_SITE_ROOT=_site` 检查待上传目录，通过后发布至 GitHub Pages。新增资源建议放入已有的公开目录。

第三方授权见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
