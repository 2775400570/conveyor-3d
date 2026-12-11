# Conveyor 3D · 输送机产品三维实时预览

基于 **Three.js** 的工业输送机（同步带线体 / 头部工位）产品级三维实时预览。纯前端、零构建、离线可用：`three` 已 vendor 到仓库内，用任意静态服务器打开 `index.html` 即可。

![头部工位整机渲染](machine.png)

## 特性

- **产品级建模**：头部工位、同步带线体、型材机架等全部由代码程序化生成，无外部模型依赖
- **PBR 材质系统**：金属/喷塑/橡胶/警示件分材质组，程序化贴图（拉丝、烤漆颗粒、地面纹理）
- **多环境光照**：日光 / 阴天 / 黄昏 / 夜景等预设，支持一键切换与 HDR 室内环境
- **后期处理**：SSAO + 色调映射（ACES）输出，接近实拍的明暗关系
- **配色方案（Colorway）**：按客户 VI 切换设备主色，实时生效
- **交互**：OrbitControls 轨道操作，画质/尺寸自适应，移动端可用
- **调试相机**：`?dbg=1` 暴露 `window.__dbgCam(pos, target, fov)`，便于截图比对与验收

## 快速开始

静态服务器即可（ES Module + importmap，不能直接双击 `file://` 打开）：

```bash
# 方式一：Python
python -m http.server 5173

# 方式二：Node
npx serve -l 5173
```

打开 <http://localhost:5173/index.html>

### URL 参数

| 参数 | 取值 | 说明 |
| --- | --- | --- |
| `p` | `headstation` \| `highspeed` | 选择产品：头部工位（实拍款）/ 头部工位（型材款） |
| `scene` | 见 `src/environments.js` | 选择光照环境预设 |
| `size` | 如 `1280x720` | 固定渲染尺寸 |
| `dbg` | `1` | 开启调试相机接口 |

例：`http://localhost:5173/index.html?p=headstation&scene=dusk`

## 目录结构

```
index.html              # 页面骨架、HUD、importmap
src/
  main.js               # 场景装配、相机/控制器、UI 绑定、产品切换
  environments.js       # 光照与环境预设
  postfx.js             # SSAO / 色调映射后期链
  lib/
    geometry.js         # 圆角盒、圆柱等基础几何封装
    materials.js        # 材质库（喷塑、镀锌、橡胶、警示色…）
    textures.js         # 程序化贴图生成
    colorway.js         # 客户配色方案
  products/
    headstation.js      # 头部工位（实拍款，含急停操作盒）
    highspeed.js        # 头部工位（型材款）
    conveyor.js         # 同步带线体
    line.js             # 整线编排
vendor/                 # vendored three.js r170 + addons（离线可用）
blender/conveyor_build.py  # Blender 侧建模脚本（辅助产出参考）
```

## 环境要求

- 现代浏览器（支持 ES Module、WebGL2）
- Node 仅用于本地静态服务器与 `npm install three`（可选，仓库已 vendored）

## 说明

- `src/products/headstation.js` 中的急停操作盒、护罩等细节按实拍照片反复比对校准（见 `cmp.png`，左为实拍、右为渲染）。
- 根目录若干 `*.png` 为开发期截图，未纳入版本管理（见 `.gitignore`）。

## License

ISC
