# 整理小屋 · 书架、画桌与手感试验台

[回到项目首页](../README.md) · [冬日音乐盒与雪境工坊](workshop.md)

以下命令均从仓库根目录运行。未安装依赖时先执行一次 npm ci。

## M2 S2.2.2 午后画桌

使用 Node.js 22.13 或以上版本，首次安装执行 `npm ci`，再用 `npm run build:studio` 构建独立离线游戏 `studio.html`。支持 WebGL 2 的浏览器可以直接打开。初次进入即可拖动笔身，抓端部转动，长按拿起。腾空画纸后要把五支笔摆齐。可以成一组或分成三支和两支，组内笔尖同向，端头齐，间距匀，组间方向自由。支持并排与均匀扇形。可中途欣赏、再摆、撤销。书签保存进度，已收好作品与草稿保留在本标签页。用 `?blind=1` 启动独立、默认静音的盲测。

[S2.2.2 修订与验收](S2.2.2-acceptance.md) · [整齐判定](S2.2.1-acceptance.md) · [原完整流程](S2.2-acceptance.md) · `npm test` 运行逻辑与渲染模块回归。装有 Python Playwright 和 Edge 时，在本目录执行 `python -B tests/studio_browser.py`，鼠标和模拟触控可以分别追加 `desktop` 或 `mobile`。另装有 FFmpeg 后可运行 `python -B tests/studio_video.py` 录制两种构图。正式画桌的证据路径为 `evidence/s222/`。

长按提起时优先双侧居中，保护已成形的扇形与桌沿。画室设置中的「调节画笔手感 → 对齐」可调角度、侧向捕获范围、修正总距离、横向上限和默认中心距。开关与五项参数一同保存。旧作品仅在能读取同一会话存储时恢复。打开旧副本并不会替换当前书签。

`node tests/drawing_compare.mjs` 以 `tests/fixtures/drawing-traces.json` 中的 S2.2.1 轨迹作对照，逐点比较 60 条轨迹的位姿、压力与受阻标志。可选传入 S2.1 源码目录再查桌沿改动前的差异。`node --test tests/ruler222.test.js` 运行无渲染长短直尺验证。`python -B tests/studio_revision222.py` 在隔离的 Edge 页面测试落点、旧作迁移、拒放和辅助预设。

## S2.1.1 偏心碰撞试验台

使用 Node.js 22.13 或以上版本。首次安装执行 `npm ci`，之后用 `npm run build:drawing` 生成离线单文件 `drawing.html`。支持 WebGL 2 的浏览器可直接打开。默认进入偏心碰撞试验。分别选左端、正中、右端，点「等距试推」比较黄笔的方向和角度。顶部可切换单笔、双笔或五笔。拖笔身推移，抓笔端向侧面画弧，按住不动可拿起。先试双笔「转笔相碰」，再试五笔「五笔连推」和「抽出中间」。无挡板桌沿允许悬空，重心越界后滑落。点暂存区的彩铅拾回。一整次拖动只撤销一步。

[偏心与桌沿验收](S2.1.1-acceptance.md) · [多笔试验范围与验收](S2.1-acceptance.md) · [原单笔参数](S2-acceptance.md) · 执行 `npm test` 检查交互、轮廓和会话，`node tests/drawing_stress.mjs` 复测固定种子的连续操作。若已安装 Python、Playwright 与 Edge，构建后执行 `python -B tests/drawing_browser.py`，复核鼠标、模拟触控和参数导入导出。可追加 `impact`、`pair`、`five` 或 `single` 单独复测。证据写入 `evidence/s211/`。全部入口可用 `npm run build` 构建。

## M2 S1.4.1 亲手摆正

用 Node.js 22.13 或以上版本，在仓库根目录执行 `npm ci`、`npm test`、`npm run build:arrange`。用支持 WebGL 2 和 WebAssembly 的浏览器打开生成的 `arrange.html`。网页已内置依赖，可离线玩。

直接推书脊中间，抓顶部向侧面拨，抓架上平书的一端上提。长按桌面平书中部送入窄缝，书会立起。送入宽空位则可以平放。左上角书签保存试摆进度，灯泡提示待整理处，右上设置中的「书架手感」提供四页参数。

[书架需求、参数和验收标准](S1-acceptance.md) 包含原有 16 项验收和 S1.4.1 的 11 项修订对照。在已安装 Python、Playwright 和 Edge 的环境中执行 `python -B tests/revision141.py`，可复测偏心搬动、高摞取放、调参后存档以及保存重试。执行 `node tests/order-examples.mjs` 后，打开 `evidence/s14/order/index.html` 查看 8 种摆法的判定图解。

进度和收好的作品保存在同一标签页。刷新后按记录时的物理参数恢复布局，编辑中的整齐标准使用当前设置。若页面提示仅本页保留，请在刷新前点「重试保存」。浏览器阻止存储时，离开页面可能丢失尚未写入的更改。

## 书架代码入口

| 职责 | 从哪里读 |
| --- | --- |
| 输入与会话 | `src/gestures.js` 管指针捕获和长按。`src/session.js` 管快照、撤销和确认。`src/play.js` 接入场景、提示和试玩记录。 |
| 手势 | `src/reading/stage.js` 拾取抓点。`src/arrange/grip.js` 辨认意图，`actions.js` 分派推移、绕支点旋转、拿起和插书。 |
| 桌面与进度 | `src/reading/deskAim.js` 按支撑面转换抓点。`src/progress.js` 处理书签和作品的读取、预写复验、一次写入及重试。 |
| 落位与停稳 | `src/reading/controls.js` 在松手时调用动作的 release，再经 `rules.js` 求解。`surfaces.js` 处理摆放与支撑，`physics.js` 负责书架左右和高度方向的截面物理。 |
| 目标 | `src/arrange/scene.js` 组合合法性、开局差异与 `order.js` 的视觉规则。`judgeOrder` 单独返回的 tidy 只表示整齐度。 |

执行 `npm run build` 生成四个独立入口。S1.4 使用 `src/arrange`，同时依赖 `src/reading` 和 `src/shelf`。两个旧入口 `reading.html`、`shelf.html` 用于对照，可分别用 `npm run build:reading`、`npm run build:shelf` 生成。重建会沿用当前共享模块，历史交付版本以各自归档文件为准。`index.html` 是下方的试验台。

## M1.1.0 手感试验台

在项目根目录依次执行 `npm ci`、`npm test`、`npm run build`，再用支持 WebGL 2 的浏览器打开生成的 index.html 离线试玩。八张桌面各自保留当前会话的位置、参考线和操作历史。桌面端的调节面板可关闭，手机点右上角滑杆按钮打开。

## 第一次使用

- **自动**　直接移动推东西，默认按住 180 毫秒拿起。长按门槛可在「操作」页调节。开始推后中途停顿仍为推。拿起后看桌面的落点轮廓，红叉代表这里不能放。松手只提交一次。
- **推移、拿起**　桌面左上角可固定两种操作。另有「操作 → 拿取优先」，拿起后在放不稳的位置停留约 480 毫秒会从抓取起点重新计算推移。笔盒另有「切换交换」。
- **视角**　点相机依次切换 69°、45°、30°、90°。右侧面板可调俯仰、水平角和缩放。放大后如果裁掉了桌边，用「恢复机位」找回全景。
- **参考线**　开启编辑后，从桌垫上边或左边的 ＋ 往内拉线，拖动数字调位置。在面板中可选上、中、下或左、中、右。打开「从物件取线」后点一下书，获取当时的边缘位置。锁定保留吸附，隐藏暂停吸附，收起编辑手柄仍能吸附。
- **声音**　组合八种材质，试听轻碰、重碰、落下、摩擦、挤压、连锁。单组响度与明亮度仅改变当前一对，全局参数影响所有组合。记录可查看被合并或静音的事件。
- **回放**　保留同一条手势，再切换 A 轻快、B 沉稳或慢放。手势重放使用录制时的起始摆法和参考线，按当前手感设置重新计算。内置演示从该场景初始布局开始。停止后恢复先前桌面和历史。

建议用「叠书」把小书放到大书上，将笔放在上层。拿最上面一件只带走它，推任意一层可推动整摞。再到「托盘」，把桌上的另一杯放进托盘右半边，从露出的边缘端起整盘。用「书册」试下对齐，用「全桌」试软垫推书和推杯。

## 记录与交接

切换预设会覆盖手感滑杆。刷新网页前用「导出参数」下载 JSON。完整的「记录 → 下载试验记录」还包含布局快照、最后一次有效手势和最近 480 个事件。导入时请使用相同构建版本。

选择「导入」会更新调节参数和参考线。若载入完整记录，它会转到手势所在的场景，选「刚才的操作」重放。快照不覆盖当前桌面。试验台无账号、服务器或房间存档。验收手册用另一套 JSON 备份，不能互换。

## 模块接口与后续扩展

| 位置 | 责任与复用方式 |
|---|---|
| src/model.js | 场景工厂、物件稳定 ID、初始布局、预设与历史。新增桌面先在 scenes 注册，使用同一 Desk。 |
| src/input.js | 单指捕获、长按和误移判别、受阻转推、取消。只决定动作，不修改最终布局。 |
| src/support.js | 支撑面、子树、有效覆盖和存档检查。扩充承托种类集中修改 accepted 和支撑验证。 |
| src/motion.js | 平面推挤、接触、对齐和悬空候选。统一返回 items、guides、contacts、valid、carried 等。 |
| src/guides.js | 桌边拉线、物件取线及线列表管理。相机改变时重新投影原坐标。 |
| src/camera.js、stage.js | 相机投影、射线拾取、三维造型、影子和抬升动画。支撑正确性由求解模块判断。 |
| src/tray.js、bookAssets.js、materials.js、textile.js | 物件绘制和局部形变。增加全新造型时需补模型与命中检查。 |
| src/foley.js、audio.js、soundPanel.js | 材质表与波形、接触强度和传递、并发控制、试听和参数覆盖。 |
| src/records.js、app.js | 参数与手势校验、重放样例、界面绑定和渲染调度。自定义场景若需专属演示，在 moves 注册，另在 icons.js 配图标。 |

新增物件组合通常只需场景工厂和资源。新增支撑行为、材质或几何模型仍各自需要代码与测试。物件旋转值当前固定为零。横向导轨仅保留在笔盒的推移试验中。材质形变不改变物件逻辑占位。

## 试验台构建与验证

开发环境用 Node.js 22.13 或更高版本。构建产物为根目录 index.html，模板在 src/index.html。开发依赖安装需要 npm 缓存或网络。完整游戏不使用外链。

浏览器用例用 Python 3、Playwright 和本机 Edge，录像另需 ffmpeg。用 python -m pip install -r requirements-test.txt 安装 Python 依赖。运行下列脚本会更新本地 evidence 和 checks 目录，原始录像、截图与测试轨迹单独归档。

- python tests/sessions.py 检查空间操作、落点、参考线、摄像机、手势重载。
- python tests/controls.py 检查 A/B、参数、慢放、静音和快慢推。
- python tests/mobile.py 检查横竖屏模拟触控。
- python tests/soundUI.py 对照真实声源、增益和调音参数。
- python tests/qa.py 回归输入与撤销，另可加 --quick 只执行断言。
- python tests/video.py 逐帧录制集成演示。临时图像放在 evidence/clips。
- python tests/view.py 生成桌面和移动宽度检查截图。

## 试验台文档

- [需求规格与验收标准](requirements.md)
- [实施分工与验收路线](plan.md)
- [离线验收手册](acceptance.html)
- [M1.1.0 团队自测摘要](self-test.md)

第三方许可见 [Three.js](../licenses/three.txt)、[esbuild](../licenses/esbuild.txt) 和 [Rapier 2D](../licenses/rapier.txt)。
