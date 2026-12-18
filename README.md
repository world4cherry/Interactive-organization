# 整理小屋 · Interactive Organization

一款围绕「亲手把东西摆舒服」设计的 3D H5 整理游戏。推齐书脊、拨正彩铅，或给小火车让出一圈通畅的轨道。物件怎么摆由玩家决定，整理好的样子会留在最后的演出里。

[快速开始](#快速开始) · [自制关卡](#用雪境工坊制作关卡) · [技术方案](#技术方案) · [验证与测试](#验证与测试)

![极光快递的实际游戏画面，十二件摆件散落在一圈雪地铁路周围](docs/images/aurora.jpg)

## 项目背景

最初的灵感来自一个小动作。一排铅笔里，有一支笔尖朝反了。伸手把它转过来，最后几毫米轻轻对齐，伴随一声清脆的咔嗒。

早期原型把这个瞬间做成了短关卡。试玩中发现，如果每件物品只有一个正确位置，玩家容易把精力花在猜答案上。现在的设计给玩家一个能看懂的整理目标，同时保留多种摆法。

- **抓哪里，怎么动。** 推书脊中间可以挤动相邻书本，拨书顶可以改变倾角。碰到笔端与碰到笔身，旁边彩铅的转动幅度也不同。
- **松手后有反馈。** 物件会受到邻物、边沿和支撑面的约束。对齐、落位、受阻有可见反馈，静音时也能分辨。
- **整理结果值得欣赏。** 玩家可继续微调、撤销或收好。在冬日音乐盒中，列车经过摆件时会点亮它们，摆件的方位决定音符出现的次序。

## 当前版本

这个仓库的初始版本收录了书架、画桌、冬日音乐盒和配套创作工具。各场景有独立的 HTML 入口，推荐先玩《极光快递》，再到工坊试着改变开局。

| 场景 | 可玩的内容 | 构建后的入口 |
| --- | --- | --- |
| 雪夜小站 | 6 件摆件，3 件占轨。适合熟悉平推、拿起、转向和发车 | `snow.html` |
| **极光快递** | 12 件摆件，9 件占轨。沿内外圈摆放小屋、松树、雪人、礼盒和驯鹿 | `aurora.html` |
| 雪境工坊 | 从空白或模板制作关卡，实时检查，隔离试玩，导出独立游戏 | `snow-editor.html` |
| 午后书架 · S1.4.1 | 推挤、抽出、插书、扶正、平放和叠放，整理后可欣赏、再摆或收好 | `arrange.html` |
| 午后画桌 · S2.2.2 | 连推、偏心旋转和辅助对齐。腾空画纸，按组整理五支笔 | `studio.html` |

冬日音乐盒以整圈轨道畅通和物件合法落位为发车条件。9 件占轨描述《极光快递》的初始局面。玩家可以连推多件，也可以把最后一只驯鹿放进内圈或留在外圈，游戏没有固定步数和摆放顺序。

## 快速开始

构建需要 **Node.js 22.13 或更高版本**和 npm。运行需要支持 WebGL 2 与 WebAssembly 的浏览器。

```sh
git clone https://github.com/world4cherry/Interactive-organization.git
cd Interactive-organization
npm ci
npm run build:editor
```

在仓库根目录双击 `aurora.html`、`snow.html` 或 `snow-editor.html`。构建会将脚本、样式、模型、贴图和物理运行库内嵌到 HTML 中。构建完成后可以离线运行，也可单独复制一个文件给其他人试玩。

| 命令 | 产物 |
| --- | --- |
| `npm run build:editor` | 雪境工坊、雪夜小站、极光快递 |
| `npm run build:arrange` | 午后书架 |
| `npm run build:studio` | 午后画桌 |
| `npm run build` | 全部入口，包括手感试验台 `index.html`、书架试验页 `shelf.html` 和 `reading.html`、画桌试验台 `drawing.html` |

### 冬日音乐盒怎么玩

拖动摆件平推，按住片刻再拖可以提起跨过邻物。拨动边缘或点旋转按钮改变朝向。拖动空白区域环视，点眼睛切换俯视。红圈表示无法放下，松手会恢复本次抓取前的布局。

当轨道畅通时点「发车」。列车绕镇一周后，可以再摆、重播或收好。收好的小镇保存在当前浏览器标签页的会话中。键盘可用 `[` 和 `]` 切换物件、方向键移动、`Q` 和 `E` 旋转、空格发车。

## 用雪境工坊制作关卡

![雪境工坊的实际界面，左侧为素材库，中间为三维视口，右侧为关卡设置和开局检查](docs/images/workshop.jpg)

1. 打开 `snow-editor.html`。点击左上角关卡名，新建空白关卡或复制已有设计。
2. 选择雪夜或极光主题。从左侧摆件库拖入模型，调整位置、角度和数量。可以重复使用同一造型。
3. 给玩家留出摆放空间。橙色表示占轨，红色表示重叠、出界或碰到停靠的列车。存在冲突、没有摆件或开局已可通车时，工坊会提示先调整。
4. 点「试玩」亲自整理到发车。返回工坊时仍保留原先设计的开局。
5. 「保存关卡」得到可再次导入的 JSON，「导出游戏」得到可独立运行的 HTML。需要跨设备交接时请保留 JSON，本机自动保存的草稿依赖当前浏览器存储。

**制作范围**　工坊支持同一铁路底盘、两套主题、六种预制体、最多 16 件摆件。新增同类开局可以全部通过界面完成。全新模型、轨道形状、碰撞体、通关规则和演出逻辑仍需程序接入。开局检查验证几何合法性，无法保证所有自建布局都有解，发布前建议实际试玩至发车。

示例数据见 [雪夜小站](src/snow/levels/original.json) 和 [极光快递](src/snow/levels/aurora.json)。详细操作见 [工坊制作与验收手册](docs/workshop.md)。

## 技术方案

| 模块 | 方案与职责 |
| --- | --- |
| 渲染与美术 | Three.js r174 渲染正交三维场景，支持视角切换、射线拾取、阴影与灯光。冬日音乐盒混用程序建模和 Kenney 的 glTF 资源，工坊缩略图与游戏共享模型。 |
| 物理与手感 | 书架使用 Rapier 2D 配合受控手势，画桌使用平面几何扫掠与偏心碰撞，冬日音乐盒使用 Rapier 3D 的形状查询。手势层决定平推、提起和旋转的意图，场景层处理阻力、支撑和落位。 |
| 关卡与判定 | 预制体定义尺寸和碰撞形状，关卡 JSON 存放实例编号、类型、位置和朝向。工坊和游戏共用边界、停靠列车碰撞及轨道占用检测。 |
| 可视化编辑 | 嵌入 Three.js Editor r174 的场景、选择、命令和历史模块，配合中文面板和共享的游戏视口。一次连续拖动产生一条撤销记录。 |
| 流程与声音 | 共用交互会话、撤销和进度管理。Web Audio 在本地合成材质反馈和音乐盒旋律，发车时按玩家的实际布局编排音符。 |
| 构建与交付 | 原生 JavaScript 模块和 esbuild。命令行构建与工坊导出使用同一播放器模板，试玩在独立的沙箱 iframe 内进行。 |

### 代码导航

| 路径 | 适合从这里开始 |
| --- | --- |
| [src/snow](src/snow) | 冬日音乐盒的场景、碰撞、轨道、灯光、音乐和关卡数据 |
| [src/snow-editor](src/snow-editor) | 编辑器适配、素材摆放、手势、草稿和文件交接 |
| [src/session.js](src/session.js) · [src/progress.js](src/progress.js) | 游戏会话、撤销、保存与恢复 |
| [src/geometry](src/geometry) · [src/manipulation](src/manipulation) | 复用的几何检测与物件操控 |
| [src/arrange](src/arrange) · [src/studio](src/studio) | 书架与画桌的完整游戏流程 |
| [pack.cjs](pack.cjs) · [tests](tests) | 离线构建、逻辑测试与浏览器验收 |

## 验证与测试

运行 `npm test` 可执行 Node.js 逻辑测试。浏览器验收还需要 Python、Playwright 和本机 Microsoft Edge。以下命令从仓库根目录运行。

```sh
npm run build
npm test
python -m pip install -r requirements-test.txt
python -B tests/snow_browser.py
python -B tests/aurora_browser.py
python -B tests/workshop_browser.py
python -B tests/workshop_author.py
```

初始版本的团队自测通过 355 项逻辑测试和 128 项浏览器检查。其中一项从空白场景开始，仅通过界面复刻《极光快递》，验证导出的 JSON 与设计表逐字段一致，独立 HTML 与命令行构建产物逐字节一致。窄屏触控由桌面浏览器模拟，手机真机性能和真人首次体验仍待验证。

更多资料见 [冬日音乐盒规则](docs/snow.md)、[书架与画桌操作指南](docs/labs.md)、[书架验收](docs/S1-acceptance.md)、[画桌验收](docs/S2.2.2-acceptance.md) 和 [手感试验台需求](docs/requirements.md)。

## 第三方组件与美术来源

- [Three.js](licenses/three.txt) 与 [Three.js Editor](licenses/three-editor.txt) 使用 MIT 许可。编辑器的上游版本和适配范围见 [来源说明](src/snow-editor/vendor/README.md)。
- [Rapier](licenses/rapier.txt) 使用 Apache-2.0 许可，[esbuild](licenses/esbuild.txt) 使用 MIT 许可。
- [Kenney Holiday Kit](https://kenney.nl/assets/holiday-kit) 使用 CC0，所用模型和纹理列于 [资源清单](licenses/kenney-snow.txt)。
