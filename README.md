# 黎哇厨房（Liwa Kitchen）

基于 **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Zustand + Capacitor 7** 重构的私房菜本与好友聚餐点菜助手，一套代码同时产出 **Web（PWA 离线网页）** 与 **Android APK**，继续直连原 CloudBase 云端数据库（保留全部 15 个默认分类与 92 道分碗菜谱）。

## 核心特性
- **真实物理分碗与无量调料**：`用料（X 碗）` 按实际装碗顺序拆分，特殊碗标 `腌肉 / 腌鱼 / 料汁 / 粉浆 / 香料`，最后一张 `调料` 仅列需从柜子拿出的纯名称；步骤直奔开火烹饪，支持火候徽章与行内点击倒计时。
- **厨房跟做模式**：Web 端调用 `WakeLock`、Android APK 调用原生 `KeepAwake` + `Haptics` + `LocalNotifications`（切后台也能系统通知响铃提醒）。
- **微信群免安装点菜**：新建饭局后一键复制点菜网页链接发到微信群，好友点开即可浏览菜谱、点菜、附议与报忌口，零安装、零审核。
- **买菜清单与虚拟冰箱**：支持自定义采购分区与食材归属、行内调量、已购一键入库至三温区冰箱、临期急吃提醒与冰箱可做菜谱匹配。

## 本地开发与测试
```bash
pnpm install
pnpm dev          # 启动本地开发服务（默认 http://localhost:5174）
pnpm test         # 运行核心引擎 Vitest 单元测试
pnpm build        # 类型检查并打包 PWA 生产包至 dist/
pnpm test:e2e     # 运行 Playwright 端到端全流程与多端视口测试
```

## 部署到自有云服务器

### 方式 A：直接 Nginx 托管 `dist/`
1. 本地或服务器上执行 `pnpm build` 生成 `dist/`。
2. 将 `dist/` 上传到服务器（如 `/var/www/liwa-kitchen`），参考 `deploy/nginx.conf` 配置反向代理与 SPA 回退（`try_files $uri $uri/ /index.html;`）。
3. **建议配置 HTTPS**（如 Let's Encrypt / Caddy / Nginx SSL），PWA 离线缓存、屏幕常亮（WakeLock）与剪贴板一键复制在 HTTPS 下完整生效。

### 方式 B：Docker 一键启动
```bash
cd deploy
docker compose up -d --build
```
默认暴露 `8080` 端口，前置反代挂载你的 HTTPS 域名即可。

## 构建 Android APK
- **本地构建**：需安装 JDK 21 与 Android SDK（`ANDROID_HOME`），运行：
  ```bash
  pnpm android:apk
  ```
  产物输出至 `android/app/build/outputs/apk/debug/app-debug.apk`。
- **云端自动构建**：推送代码到 GitHub `main` 分支后，可在仓库 **Actions → Build Android APK** 直接下载最新 `liwa-kitchen-android-apk`。
