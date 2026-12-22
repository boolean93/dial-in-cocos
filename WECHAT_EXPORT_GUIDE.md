# DIAL IN 3D · Cocos Creator 3.8 微信小游戏版

专为 **微信小游戏竖屏（`720 × 1280`）** 设计的单手操作 3D 意式咖啡模拟器，**主包资源仅 `384 KB`**，所有 **11 个 Blender 5.0 `.glb` 精模（`2.5 MB`）** 放入独立分包 `assets/bundle_models/`，轻松满足微信小游戏 **首包 `< 4 MB`** 红线。

## 目录结构
```text
DialInCocos/
├── assets/
│   ├── bundle_models/          # 分包：11 个 Blender 5.0 .glb（2.5 MB）
│   ├── resources/
│   │   ├── audio/              # 15 个 22.05kHz 咖啡拟音 WAV（260 KB）
│   │   └── portraits/          # 4 张 256px 客人插画头像（112 KB）
│   └── scripts/
│       ├── core/               # GameData / GameState(18×18 达西物理) / SoundFX / WxBridge / BookooDisplay
│       ├── scene/              # EspressoBarController（全 8 步 3D 交互 & 竖屏机位）
│       └── ui/                 # PortraitHUD（微信胶囊安全区 + 单手底部大按钮坞）
├── settings/v2/packages/project.json   # 720×1280 竖屏适配
└── package.json                # Cocos Creator 3.8.5
```

## 5 步导出微信小游戏
1. 从官网安装 **Cocos Dashboard**（https://www.cocos.com/cocos-creator）→ 在 Dashboard 内安装 **Cocos Creator 3.8.5**（自动匹配 Apple Silicon `arm64`）。
2. 在 Dashboard 中 **导入本项目** `/Users/boolean93/Documents/咖啡器具/DialInCocos`。
3. 选中 `assets/bundle_models` 文件夹 → 右侧属性勾选 **配置为 Bundle**，**压缩类型**选 `小游戏分包`（名称保持 `bundle_models`）。
4. 在 `assets/scenes/` 新建主场景 `Main.scene`：
   - 场景下挂载一个空节点 `EspressoBar`，挂 `EspressoBarController` 组件，拖入 `Main Camera`；
   - `Canvas` 下挂 `PortraitHUD` 组件，拖入 `EspressoBarController` 引用；
   - 保存场景即可预览竖屏体验。
5. 菜单 **项目 → 构建发布 → 微信小游戏**：
   - 填入微信小游戏 **AppID**（测试可用测试号）；
   - 勾选 **初始场景分包 / 裁剪无用引擎模块**；
   - 点击 **构建 → 用微信开发者工具打开**，手机扫码真机试玩（自带 **短震动反馈、胶囊安全区、转发分享、激励视频广告接口预留**）。

## 已通过校验
- TypeScript 语法与资产路径校验完毕（核心逻辑已从验证版本完整移植）。
- 豆子堆积使用 `dosing_boat.glb` 实测内壁曲面公式，**零穿模**。
- 全局原生 Touch 事件，**彻底无手机浏览器长按弹出复制框问题**。
