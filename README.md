# 全栈待办事项应用

React + Vite 前端，Express 后端，Supabase PostgreSQL 数据库。

## 功能

- 邮箱密码注册 / 登录（密码 bcrypt 加密，JWT 鉴权）
- 待办的增删改查，仅能操作当前登录用户自己的数据
- 统计待完成 / 已完成数量
- 列表按创建时间倒序展示
- 响应式界面

## 环境要求

- Node.js 18+
- 已在 Supabase 创建 `users` 和 `todos` 表

## 数据表结构

如果表还没建好，或字段名不一致，请在 Supabase SQL Editor 中执行：

```sql
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password text not null,
  created_at timestamptz default now()
);

create table if not exists todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  completed boolean not null default false,
  created_at timestamptz default now()
);

-- 本项目由 Express 后端读写数据，建议关闭这两张表的 RLS
-- 否则 anon key 可能被策略拦截
alter table users disable row level security;
alter table todos disable row level security;
```

## 本地运行

1. 安装依赖

```bash
npm install
```

2. 配置环境变量

复制 `.env.example` 为 `.env`，填入你的 Supabase 配置：

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
JWT_SECRET=please-change-this-to-a-long-random-secret
PORT=3001
```

`SUPABASE_URL` 和 `SUPABASE_ANON_KEY` 可在 Supabase Dashboard → Settings → API 中找到。

3. 启动前后端（同一条命令）

```bash
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:3001

也可以分开启动：

```bash
npm run server
npm run client
```

## 演示账号

打开登录页后，点击「没有账号？切换到注册」，会自动填入：

- 邮箱：`demo@todo.app`
- 密码：`demo123456`

点击「注册」即可开始体验。之后可用同一账号登录。

## API

| 方法 | 路径 | 说明 | 鉴权 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 注册 | 否 |
| POST | `/api/auth/login` | 登录，返回 JWT | 否 |
| GET | `/api/todos` | 获取当前用户待办 | Bearer JWT |
| POST | `/api/todos` | 创建待办 | Bearer JWT |
| PUT | `/api/todos/:id` | 切换完成状态 | Bearer JWT |
| DELETE | `/api/todos/:id` | 删除待办 | Bearer JWT |

待办接口请求头示例：

```
Authorization: Bearer <jwt-token>
```

后端会从 token 中解析 `user_id`，并据此过滤数据，用户无法操作他人的待办。

## 项目结构

```
todo-app/
├── src/
│   ├── App.jsx
│   ├── main.jsx
│   ├── index.css
│   └── components/
│       ├── Login.jsx
│       └── TodoList.jsx
├── server.js
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── .env.example
├── vercel.json
├── render.yaml
└── README.md
```

前端开发时通过 Vite 代理把 `/api` 转发到 `http://localhost:3001`。生产环境请设置 `VITE_API_URL` 为 Render 后端地址。

## 部署指南

### 后端部署（Render）

1. 访问 [render.com](https://render.com)，用 GitHub 登录
2. 点击 **New → Web Service**
3. 连接仓库：`1520304347/todo-app`
4. 配置：
   - **Name:** `todo-app-api`
   - **Environment:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
5. 在 **Environment Variables** 添加：
   - `SUPABASE_URL` = 你的 Supabase URL
   - `SUPABASE_ANON_KEY` = 你的 Supabase Anon Key
   - `JWT_SECRET` = 你的 JWT 密钥
6. 点击 **Create Web Service**，等待部署完成
7. 复制生成的 `.onrender.com` 地址

### 前端部署（Vercel）

1. 访问 [vercel.com](https://vercel.com)，用 GitHub 登录
2. 点击 **Add New → Project**
3. 选择仓库：`1520304347/todo-app`
4. **Framework Preset** 选择 Vite
5. **Environment Variables** 添加：
   - `VITE_API_URL` = 你的 Render 后端地址（如 `https://todo-app-api.onrender.com`，不要末尾斜杠）
6. 点击 **Deploy**，等待完成
7. 访问生成的 `.vercel.app` 地址验证

> 注意：先完成后端部署，再把 Render 地址填进 Vercel 的 `VITE_API_URL`。若先部署了前端，改环境变量后需要重新 Deploy。

