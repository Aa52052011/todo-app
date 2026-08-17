import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
import { createClient } from '@supabase/supabase-js'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 3001

const { SUPABASE_URL, SUPABASE_ANON_KEY, JWT_SECRET } = process.env

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !JWT_SECRET) {
  console.error('Missing environment variables. Please set SUPABASE_URL, SUPABASE_ANON_KEY, and JWT_SECRET in .env')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

const USER_SELECT = 'id, email, password_hash'
const TODO_SELECT = 'id, title, is_completed, priority, created_at, user_id'
const PRIORITY_VALUES = ['高', '中', '低']
const PRIORITY_RANK = { 高: 0, 中: 1, 低: 2 }

function normalizePriority(value) {
  return PRIORITY_VALUES.includes(value) ? value : '中'
}

function sortTodosByPriority(list) {
  return [...list].sort((a, b) => {
    const rankA = PRIORITY_RANK[a.priority] ?? 1
    const rankB = PRIORITY_RANK[b.priority] ?? 1
    if (rankA !== rankB) return rankA - rankB
    return new Date(b.created_at || 0) - new Date(a.created_at || 0)
  })
}

app.use(cors())
app.use(express.json())

function mapUser(row) {
  return {
    id: row.id,
    email: row.email,
  }
}

function mapTodo(row) {
  return {
    id: row.id,
    title: row.title,
    completed: Boolean(row.is_completed),
    priority: normalizePriority(row.priority),
    created_at: row.created_at,
    user_id: row.user_id,
  }
}

function signToken(user) {
  return jwt.sign(
    { user_id: user.id, email: user.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  )
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication token missing' })
  }

  const token = header.slice(7)
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    if (!payload.user_id) {
      return res.status(401).json({ error: 'Invalid token' })
    }
    req.userId = payload.user_id
    req.userEmail = payload.email
    next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
}

function dbError(error) {
  if (!error) return 'Database operation failed'
  if (error.code === '23505') return 'This email is already registered'
  if (error.code === '42501' || /row-level security|permission denied/i.test(error.message || '')) {
    return 'Database permission denied. Please run the grant statements in schema.sql.'
  }
  if (/column .*priority.* does not exist/i.test(error.message || '')) {
    return "The todos table is missing a priority column. Run: alter table public.todos add column if not exists priority text default '中';"
  }
  return error.message || 'Database operation failed'
}

app.post('/api/auth/register', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const password = String(req.body?.password || '')

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' })
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' })
    }

    const hashed = await bcrypt.hash(password, 10)
    const { data, error } = await supabase
      .from('users')
      .insert({
        email,
        password_hash: hashed,
      })
      .select(USER_SELECT)
      .single()

    if (error) {
      const status = error.code === '23505' ? 409 : 500
      return res.status(status).json({ error: dbError(error) })
    }

    const user = mapUser(data)
    const token = signToken(user)
    res.status(201).json({ token, user })
  } catch (err) {
    res.status(500).json({ error: err.message || 'Registration failed' })
  }
})

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const password = String(req.body?.password || '')

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' })
    }

    const { data: row, error } = await supabase
      .from('users')
      .select(USER_SELECT)
      .eq('email', email)
      .maybeSingle()

    if (error) {
      return res.status(500).json({ error: dbError(error) })
    }
    if (!row) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    const matched = await bcrypt.compare(password, row.password_hash)
    if (!matched) {
      return res.status(401).json({ error: 'Invalid email or password' })
    }

    const user = mapUser(row)
    const token = signToken(user)
    res.json({ token, user })
  } catch (err) {
    res.status(500).json({ error: err.message || 'Login failed' })
  }
})

app.get('/api/todos', authMiddleware, async (req, res) => {
  try {
    let { data, error } = await supabase
      .from('todos')
      .select(TODO_SELECT)
      .eq('user_id', req.userId)
      .order('created_at', { ascending: false })

    if (error && /priority does not exist/i.test(error.message || '')) {
      const fallback = await supabase
        .from('todos')
        .select('id, title, is_completed, created_at, user_id')
        .eq('user_id', req.userId)
        .order('created_at', { ascending: false })
      data = fallback.data
      error = fallback.error
    }

    if (error) {
      return res.status(500).json({ error: dbError(error) })
    }
    res.json(sortTodosByPriority((data || []).map(mapTodo)))
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to load todos' })
  }
})

app.post('/api/todos', authMiddleware, async (req, res) => {
  try {
    const title = String(req.body?.title || '').trim()
    if (!title) {
      return res.status(400).json({ error: 'Todo title is required' })
    }

    const priority = normalizePriority(req.body?.priority)
    const { data, error } = await supabase
      .from('todos')
      .insert({
        title,
        is_completed: false,
        priority,
        user_id: req.userId,
      })
      .select(TODO_SELECT)
      .single()

    if (error) {
      return res.status(500).json({ error: dbError(error) })
    }
    res.status(201).json(mapTodo(data))
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to create todo' })
  }
})

app.put('/api/todos/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params

    const { data: existing, error: findError } = await supabase
      .from('todos')
      .select(TODO_SELECT)
      .eq('id', id)
      .eq('user_id', req.userId)
      .maybeSingle()

    if (findError) {
      return res.status(500).json({ error: dbError(findError) })
    }
    if (!existing) {
      return res.status(404).json({ error: 'Todo not found or access denied' })
    }

    const { data, error } = await supabase
      .from('todos')
      .update({ is_completed: !existing.is_completed })
      .eq('id', id)
      .eq('user_id', req.userId)
      .select(TODO_SELECT)
      .single()

    if (error) {
      return res.status(500).json({ error: dbError(error) })
    }
    res.json(mapTodo(data))
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to update todo' })
  }
})

app.delete('/api/todos/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params

    const { data: existing, error: findError } = await supabase
      .from('todos')
      .select('id')
      .eq('id', id)
      .eq('user_id', req.userId)
      .maybeSingle()

    if (findError) {
      return res.status(500).json({ error: dbError(findError) })
    }
    if (!existing) {
      return res.status(404).json({ error: 'Todo not found or access denied' })
    }

    const { error } = await supabase
      .from('todos')
      .delete()
      .eq('id', id)
      .eq('user_id', req.userId)

    if (error) {
      return res.status(500).json({ error: dbError(error) })
    }
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to delete todo' })
  }
})

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`)
})
