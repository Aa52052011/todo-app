import { useState } from 'react'

const DEMO_EMAIL = 'demo@todo.app'
const DEMO_PASSWORD = 'demo123456'
const API_BASE = import.meta.env.VITE_API_URL || ''

export default function Login({ onAuth }) {
  const [isRegister, setIsRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const switchMode = () => {
    const next = !isRegister
    setIsRegister(next)
    setError('')
    if (next) {
      setEmail(DEMO_EMAIL)
      setPassword(DEMO_PASSWORD)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const endpoint = isRegister ? `${API_BASE}/api/auth/register` : `${API_BASE}/api/auth/login`
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Request failed')
      }
      onAuth(data.token, data.user.email)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold text-indigo-600">✅ Todo</h1>
          <p className="mt-2 text-sm text-slate-500">Track everything you need to get done today</p>
        </div>

        <div className="rounded-2xl bg-white p-8 shadow-xl">
          <h2 className="mb-6 text-xl font-semibold text-slate-800">
            {isRegister ? 'Create Account' : 'Welcome Back'}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-600">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field w-full"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-600">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="input-field w-full"
              />
            </label>

            {isRegister && (
              <p className="rounded-2xl bg-indigo-50 px-3 py-2 text-xs text-brand">
                Demo account filled in: {DEMO_EMAIL} / {DEMO_PASSWORD}. You can sign up right away.
              </p>
            )}

            {error && (
              <p className="animate-fade-in rounded-2xl bg-red-50 px-3 py-2 text-sm text-danger">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-3 font-semibold text-white shadow-xl transition duration-200 hover:scale-105 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:scale-100"
            >
              {loading ? 'Please wait...' : isRegister ? 'Sign Up' : 'Log In'}
            </button>
          </form>

          <button
            type="button"
            onClick={switchMode}
            className="mt-5 w-full text-sm text-slate-500 transition duration-200 hover:text-brand hover:opacity-80"
          >
            {isRegister ? 'Already have an account? Switch to login' : "Don't have an account? Switch to sign up"}
          </button>
        </div>
      </div>
    </div>
  )
}
