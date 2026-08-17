import { useEffect, useMemo, useState } from 'react'

const PRIORITY_OPTIONS = ['高', '中', '低']
const PRIORITY_RANK = { 高: 0, 中: 1, 低: 2 }
const PRIORITY_LABELS = { 高: 'High', 中: 'Medium', 低: 'Low' }
const API_BASE = import.meta.env.VITE_API_URL || ''

function sortTodos(list) {
  return [...list].sort((a, b) => {
    const rankA = PRIORITY_RANK[a.priority] ?? 1
    const rankB = PRIORITY_RANK[b.priority] ?? 1
    if (rankA !== rankB) return rankA - rankB
    return new Date(b.created_at || 0) - new Date(a.created_at || 0)
  })
}

function escapeCsv(value) {
  const text = String(value ?? '')
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

function formatTime(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return String(iso)
  const pad = (num) => String(num).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function TodoList({ auth, onLogout }) {
  const [todos, setTodos] = useState([])
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState('中')
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('全部')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [leavingIds, setLeavingIds] = useState([])

  const stats = useMemo(() => {
    const completed = todos.filter((item) => item.completed).length
    return {
      total: todos.length,
      pending: todos.length - completed,
      completed,
    }
  }, [todos])

  const visibleTodos = useMemo(() => {
    const query = keyword.trim().toLowerCase()
    const filtered = todos.filter((item) => {
      const titleMatched = !query || String(item.title || '').toLowerCase().includes(query)
      const statusMatched =
        statusFilter === '全部' ||
        (statusFilter === '待完成' && !item.completed) ||
        (statusFilter === '已完成' && item.completed)
      return titleMatched && statusMatched
    })
    return sortTodos(filtered)
  }, [todos, keyword, statusFilter])

  const request = async (path, options = {}) => {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
        ...(options.headers || {}),
      },
    })
    const data = await response.json().catch(() => ({}))
    if (response.status === 401) {
      onLogout()
      throw new Error(data.error || 'Session expired. Please log in again.')
    }
    if (!response.ok) {
      throw new Error(data.error || 'Request failed')
    }
    return data
  }

  const loadTodos = async () => {
    setError('')
    setLoading(true)
    try {
      const data = await request('/api/todos')
      setTodos(sortTodos(data))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadTodos()
  }, [])

  const handleAdd = async (event) => {
    event.preventDefault()
    const nextTitle = title.trim()
    if (!nextTitle) return

    setSaving(true)
    setError('')
    try {
      const created = await request('/api/todos', {
        method: 'POST',
        body: JSON.stringify({ title: nextTitle, priority }),
      })
      setTodos((prev) => sortTodos([created, ...prev]))
      setTitle('')
      setPriority('中')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleToggle = async (id) => {
    setBusyId(id)
    setError('')
    try {
      const updated = await request(`/api/todos/${id}`, { method: 'PUT' })
      setTodos((prev) => sortTodos(prev.map((item) => (item.id === id ? updated : item))))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (id) => {
    setBusyId(id)
    setError('')
    setLeavingIds((prev) => [...prev, id])
    try {
      await request(`/api/todos/${id}`, { method: 'DELETE' })
      window.setTimeout(() => {
        setTodos((prev) => prev.filter((item) => item.id !== id))
        setLeavingIds((prev) => prev.filter((item) => item !== id))
      }, 180)
    } catch (err) {
      setLeavingIds((prev) => prev.filter((item) => item !== id))
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const handleExport = () => {
    const header = ['Title', 'Status', 'Priority', 'Created At']
    const rows = visibleTodos.map((item) =>
      [
        item.title,
        item.completed ? 'Completed' : 'Pending',
        PRIORITY_LABELS[item.priority] || 'Medium',
        formatTime(item.created_at),
      ]
        .map(escapeCsv)
        .join(',')
    )
    const csv = `\uFEFF${[header.join(','), ...rows].join('\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'todos.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <h1 className="text-2xl font-bold text-indigo-600">✅ Todo</h1>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <span className="max-w-[42vw] truncate text-sm text-slate-500 sm:max-w-none">{auth.email}</span>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl px-3 py-2 text-sm font-medium text-slate-500 transition duration-200 hover:bg-red-50 hover:text-danger"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        <section className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-stretch">
          <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { label: 'Total', value: stats.total },
              { label: 'Pending', value: stats.pending },
              { label: 'Completed', value: stats.completed },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-2xl shadow-lg p-6"
              >
                <p className="text-sm opacity-90">{item.label}</p>
                <p className="mt-2 text-3xl font-bold">{item.value}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="rounded-2xl border-2 border-brand px-5 py-4 text-sm font-semibold text-brand transition duration-200 hover:bg-indigo-50 hover:opacity-90 lg:w-36"
          >
            Export CSV
          </button>
        </section>

        <form onSubmit={handleAdd} className="mb-6 flex flex-col gap-3 rounded-2xl bg-white p-5 shadow-xl sm:flex-row sm:items-center sm:p-8">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a new todo..."
            className="input-field flex-1 transition duration-200 focus:ring-2 focus:ring-indigo-300"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            aria-label="Select Priority"
            className="input-field w-full sm:w-32"
          >
            {PRIORITY_OPTIONS.map((item) => (
              <option key={item} value={item}>
                {PRIORITY_LABELS[item]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 px-5 py-3 font-semibold text-white shadow-xl transition duration-200 hover:scale-105 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
          >
            {saving ? 'Adding...' : 'Add'}
          </button>
        </form>

        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Search todos..."
            className="input-field flex-1"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-full sm:w-40"
          >
            <option value="全部">All</option>
            <option value="待完成">Pending</option>
            <option value="已完成">Completed</option>
          </select>
        </div>

        {error && (
          <p className="mb-4 animate-fade-in rounded-2xl bg-red-50 px-4 py-3 text-sm text-danger">{error}</p>
        )}

        <section className="space-y-4">
          {loading ? (
            <div className="rounded-2xl bg-white p-8 text-center text-slate-500 shadow-xl">Loading...</div>
          ) : todos.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center shadow-xl sm:p-12">
              <p className="text-5xl">📋</p>
              <p className="mt-4 font-medium text-slate-700">No todos yet</p>
              <p className="mt-1 text-sm text-slate-500">Start adding tasks above</p>
            </div>
          ) : visibleTodos.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center shadow-xl">
              <p className="text-4xl">🗒️</p>
              <p className="mt-4 font-medium text-slate-700">No matching todos</p>
              <p className="mt-1 text-sm text-slate-500">Try a different keyword or filter</p>
            </div>
          ) : (
            visibleTodos.map((todo) => {
              const leaving = leavingIds.includes(todo.id)
              const itemPriority = todo.priority || '中'
              return (
                <article
                  key={todo.id}
                  className={`flex flex-wrap items-center gap-3 rounded-2xl bg-white p-5 shadow-xl transition duration-200 hover:-translate-y-1 hover:shadow-2xl sm:flex-nowrap sm:gap-4 sm:p-8 ${
                    leaving ? 'animate-fade-out' : 'animate-fade-in'
                  }`}
                >
                  <button
                    type="button"
                    disabled={busyId === todo.id}
                    onClick={() => handleToggle(todo.id)}
                    className={`checkbox-ripple flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition duration-200 hover:scale-105 disabled:opacity-60 ${
                      todo.completed
                        ? 'border-success bg-success text-white'
                        : 'border-line bg-white hover:border-brand'
                    }`}
                    aria-label="Toggle Status"
                  >
                    {todo.completed && (
                      <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6">
                        <path d="M5 10.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>

                  <h3
                    className={`min-w-0 flex-1 truncate text-base font-medium transition duration-200 ${
                      todo.completed ? 'text-slate-400 line-through' : 'text-slate-800'
                    }`}
                  >
                    {todo.title}
                  </h3>

                  <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${
                    itemPriority === '高' ? 'bg-red-100 text-red-600' :
                    itemPriority === '中' ? 'bg-amber-100 text-amber-600' :
                    'bg-blue-100 text-blue-600'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${
                      itemPriority === '高' ? 'bg-red-500' :
                      itemPriority === '中' ? 'bg-amber-500' :
                      'bg-blue-500'
                    }`}></span>
                    {PRIORITY_LABELS[itemPriority] || 'Medium'}
                  </span>

                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                      todo.completed
                        ? 'bg-success/15 text-success'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {todo.completed ? 'Completed' : 'Pending'}
                  </span>

                  <button
                    type="button"
                    disabled={busyId === todo.id}
                    onClick={() => handleDelete(todo.id)}
                    className="rounded-xl px-2 py-2 text-sm font-medium text-danger transition duration-200 hover:bg-red-50 hover:opacity-80 hover:scale-105 disabled:opacity-60"
                  >
                    Delete
                  </button>
                </article>
              )
            })
          )}
        </section>
      </main>
    </div>
  )
}
