# PicMark - 图像标注与隐私脱敏工具

<div align="center">

![PicMark Banner](https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6)

**专业、高效的图像标注与隐私脱敏工具**

[English](./README_EN.md) · [简体中文](./README.md)

</div>

---

## ✨ 特性

### 📝 多样化标注工具
- **矩形 (Rectangle)**：框选重点区域
- **圆形 (Circle)**：强调圆形目标
- **三角形 (Triangle)**：多用途几何标注
- **直线与箭头 (Line & Arrow)**：指示方向或连接关系
- **文字 (Text)**：支持自定义颜色、背景色、字号及对齐方式，双击即可编辑

### 🔒 隐私脱敏
- **高斯模糊 (Gaussian Blur)**：专业级模糊效果
- **像素化 (Pixelate)**：马赛克效果
- **强度可调**：自由调节模糊程度
- **形状多样**：支持矩形和圆形区域模糊

### 📦 批量处理
- **多图上传**：一次性导入多张图片
- **侧边栏管理**：图片列表，支持重命名、删除、拖拽排序
- **尺寸统一**：全局等宽缩放，自动调整所有图片至统一宽度

### ⌨️ 快捷操作
- **画布操作**：滚轮缩放、右键拖拽平移
- **撤销/重做**：支持 100 步历史记录
- **快捷键**：Ctrl+Z 撤销、Ctrl+Shift+Z 重做、Delete 删除选中

---

## 🚀 快速开始

### 环境要求
- Node.js 18+

### 安装

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

应用默认运行在 [http://localhost:3000](http://localhost:3000)

### 构建生产版本

```bash
npm run build
```

构建产物将生成在 `dist/` 目录下。

---

## 🔧 技术栈

- **前端框架**：React 18 + TypeScript
- **Canvas 渲染**：Konva.js
- **样式处理**：Tailwind CSS v4
- **拖拽排序**：@dnd-kit
- **图标库**：Lucide React
- **文件处理**：JSZip (批量打包)、FileSaver (文件下载)

---

## 🌐 浏览器插件

PicMark 支持作为 Chrome 浏览器插件运行。

### 安装步骤

1. 构建项目：
   ```bash
   npm run build
   ```

2. 打开 Chrome 浏览器，进入 `chrome://extensions/`

3. 开启右上角的「开发者模式」

4. 点击「加载已解压的扩展程序」

5. 选择项目中的 `dist/` 文件夹

### 使用

点击浏览器工具栏中的 PicMark 图标，即可快速启动应用。

---

## 📄 许可证

MIT License

---

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！