# Git 配置完成指南

## ✅ 已完成的配置

### 1. Git 全局配置
- **用户名**: zhangszheng
- **邮箱**: zhangszheng@hotmail.com

### 2. 项目仓库初始化
- **仓库路径**: `c:\Users\zhang\有人数据提取`
- **初始提交**: 已完成（包含核心脚本文件）

### 3. .gitignore 文件
已创建 `.gitignore` 文件，忽略以下内容：
- `node_modules/` - 依赖包目录
- `*.log` - 日志文件
- `.DS_Store` / `Thumbs.db` - 系统文件
- `.vscode/` - IDE 配置
- `*.tmp` / `*.temp` - 临时文件

---

## 📋 常用 Git 命令

### 查看状态
```bash
git status
```

### 添加文件到暂存区
```bash
git add .                    # 添加所有文件
git add <文件名>             # 添加指定文件
```

### 提交更改
```bash
git commit -m "提交说明"
```

### 查看提交历史
```bash
git log
git log --oneline           # 简洁模式
```

### 查看文件差异
```bash
git diff                    # 查看所有更改
git diff <文件名>           # 查看指定文件更改
```

---

## 🔗 连接到 GitHub

### 第一步：在 GitHub 上创建仓库
1. 访问 https://github.com
2. 点击右上角 "+" → "New repository"
3. 填写仓库名称（如：`usr-data-extractor`）
4. 选择公开（Public）或私有（Private）
5. **不要**勾选 "Initialize this repository with a README"
6. 点击 "Create repository"

### 第二步：关联远程仓库
```bash
# 添加远程仓库（替换为您的 GitHub 仓库地址）
git remote add origin https://github.com/zhangszheng/您的仓库名.git

# 推送到 GitHub
git push -u origin master
```

### 第三步：后续推送
```bash
# 之后的推送只需运行
git push
```

---

## 📁 当前仓库状态

### 已跟踪文件
- `.gitignore`
- `package.json`
- `csv_analyzer.js`
- `final_extractor_v9.js`
- `skill_完整包/scripts/*.js`

### 未跟踪文件（可选添加）
- 数据文件：`*.json`, `*.csv`, `*.txt`
- 文档文件：`*.md`
- 压缩包：`*.zip`

---

## 💡 最佳实践建议

### 1. 提交频率
- 完成一个功能后立即提交
- 每天至少提交一次
- 提交前确保代码可以正常运行

### 2. 提交信息规范
```bash
git commit -m "feat: 添加数据提取功能"
git commit -m "fix: 修复传感器数据解析错误"
git commit -m "docs: 更新 README 文档"
git commit -m "refactor: 重构数据保存逻辑"
```

### 3. 分支管理
```bash
# 创建新分支
git branch feature-name

# 切换分支
git checkout feature-name

# 创建并切换到新分支
git checkout -b feature-name

# 合并分支
git merge feature-name
```

---

## 🔐 GitHub 身份验证

### 使用 Personal Access Token（推荐）
1. 访问 https://github.com/settings/tokens
2. 点击 "Generate new token"
3. 选择权限（至少勾选 `repo`）
4. 生成后保存 token（只显示一次）
5. 推送时使用 token 代替密码

### 配置 SSH（可选）
```bash
# 生成 SSH 密钥
ssh-keygen -t ed25519 -C "zhangszheng@hotmail.com"

# 添加 SSH 密钥到 GitHub
# 复制公钥内容
cat ~/.ssh/id_ed25519.pub
# 访问 https://github.com/settings/keys 添加
```

---

## 📝 下一步操作

1. **创建 GitHub 仓库**
   - 访问 GitHub 创建新仓库

2. **推送代码到 GitHub**
   ```bash
   git remote add origin https://github.com/zhangszheng/仓库名.git
   git push -u origin master
   ```

3. **日常开发流程**
   ```bash
   # 修改代码后
   git add .
   git commit -m "提交说明"
   git push
   ```

---

## ❓ 常见问题

### Q: 如何撤销上一次提交？
```bash
git reset --soft HEAD~1    # 保留更改
git reset --hard HEAD~1    # 丢弃更改
```

### Q: 如何忽略已提交的文件？
```bash
# 从 Git 跟踪中移除但保留本地文件
git rm --cached <文件名>
# 添加到 .gitignore
# 重新提交
git commit -m "移除文件跟踪"
```

### Q: 如何查看远程仓库信息？
```bash
git remote -v
```

---

**配置时间**: 2026-05-06  
**配置工具**: Git 2.47.1.windows.2
