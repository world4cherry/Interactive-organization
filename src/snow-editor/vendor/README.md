# Three.js Editor 的嵌入范围

上游取自 [mrdoob/three.js 的 r174 版本](https://github.com/mrdoob/three.js/tree/r174/editor/js)，采用 [MIT 许可](../../../licenses/three-editor.txt)。本目录保留上游相对路径，正文下方列出的 Git blob SHA 对应裁剪前的原文件。

工坊复用上游场景、对象选择、命令与内存历史。中文面板和关卡数据适配由项目实现。拾取、动画、网格与模型由工坊和游戏共用的雪景渲染器处理。

- `Editor.js` 提取场景容器、按索引增删对象、选中、执行命令和历史导航。只存放空的 Three.js Group，因此移除材质、几何、相机、脚本、帮助物、通用文件导入、下载和浏览器存储等依赖。构造函数接收项目提供的信号、配置与命令名称。
- `Selector.js` 保留上游逻辑。工坊在共享视图中拾取，再用实例 ID 查找对应节点并交给 Editor 选中。
- `History.js` 保留命令执行、合并、撤销、重做和清空。移除脚本更新特例、播放器监听和历史序列化。工坊试玩使用独立的游戏文档。
- `Command.js` 和六个具体命令保留运行时行为，移除序列化、按类型动态构造命令和关联导入。关卡 JSON 只经过结构校验后转换成摆件，不能加载脚本或外部历史记录。
- [项目适配器](../model.js) 将平面坐标映射到 Three.js 的 X/Z，顺时针角度映射到绕 Y 轴的负角度。每次结束拖动都执行独立的 MultiCmdsCommand，保证历史记录按手势拆分。主题和关名通过 SetValueCommand 改动场景元数据。

升级时按以下清单核对原文件与修改范围，在项目根目录执行 `node --test tests/snow-model.test.js` 并验证工坊的拖动、选择、增删、撤销与导出回读。

| r174 上游文件 | Git blob SHA |
| --- | --- |
| `editor/js/Editor.js` | `2cd5ea313250ba217dd72762f528f4b10bed7775` |
| `editor/js/History.js` | `b0f69e71650c861217cbefd78329bfeb40108043` |
| `editor/js/Command.js` | `9a227b3118ce81b81c8bfdfc7358639866ed65a5` |
| `editor/js/Selector.js` | `db4a14144de2443297eb8913c6da01243f61be3e` |
| `editor/js/commands/AddObjectCommand.js` | `2e34f88f7fd53491ae79de155299beca5c7311df` |
| `editor/js/commands/RemoveObjectCommand.js` | `37a22de1ae08204fd0034cd7e0c964abe171a12c` |
| `editor/js/commands/SetPositionCommand.js` | `8fbcefbd373cac85fad7dd594e3735e38b92189b` |
| `editor/js/commands/SetRotationCommand.js` | `f33e77bb4c7c51ffad52b917e2614f7d2d3e3cfe` |
| `editor/js/commands/MultiCmdsCommand.js` | `f9e9b0c56e99d9669d86d5a3b00f55a75248d3e5` |
| `editor/js/commands/SetValueCommand.js` | `de4b94857097bcd4374d7b514823afebfb2a7f6f` |
| `LICENSE` | `cf781430404b0ae0ba7d8dea3457a3515dd7c9b9` |
