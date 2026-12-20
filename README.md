# Gemini 视觉伴侣（gemini-skin-studio）

为 **Antigravity** 打造的桌面视觉美化 MCP 插件：支持配置开机动画视频、四档思考强度无边框动态看板娘、自定义立绘图片、主题配色及背景透明度。

## 功能概览

- 交互式皮肤设置面板（基于 MCP Apps / `@modelcontextprotocol/ext-apps`）
- 开机动画视频配置与预览
- 四档思考强度（`low` / `medium` / `high` / `xhigh`）动态看板娘切换
- 内置主题模板（`themes/gemini-imprint.json`）与配套静态资源（`assets/`）

## 安装方法

1. 将本仓库放到 Antigravity 全局插件目录：
   - Windows：`%USERPROFILE%\.gemini\config\plugins\gemini-skin-studio`
   - macOS / Linux：`~/.gemini/config/plugins/gemini-skin-studio`
2. 安装依赖：
   ```bash
   cd ~/.gemini/config/plugins/gemini-skin-studio
   npm install
   ```
3. （可选）修改 `ui/src/` 后重新构建面板界面：
   ```bash
   npm run build:ui
   ```
4. 重启 Antigravity 或在 Plugins 面板启用 **Gemini 视觉伴侣**，然后对助手说：
   - `打开 Gemini 皮肤设置面板`
   - `试播四档思考强度立绘进化动画`

## 运行时环境说明

- **Node.js**：推荐 18+（运行 `server.mjs` MCP 服务）
- **Python**：默认从 `PATH` 调用 `python` / `pythonw`；如使用自定义 Python 路径，可通过环境变量 `PYTHON_EXE`、`PYTHONW_EXE` 指定
- **伴侣运行目录**：当前默认读取 `C:\Tools\AntigravityGeminiSkin`（用于存放用户自定义视频、立绘与动态配置）

## 目录结构

```text
gemini-skin-studio/
├── assets/          # 图标、主题壁纸与边框素材
├── themes/          # 主题配色 JSON
├── ui/              # 设置面板前端源码（src/）与构建产物（dist/）
├── build-ui.mjs     # UI 构建脚本
├── mcp_config.json  # MCP 服务定义
├── plugin.json      # Antigravity 插件清单
├── package.json
└── server.mjs       # MCP 服务入口
```

## 开源协议

[MIT License](./LICENSE)
