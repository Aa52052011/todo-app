import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Login from './components/Login.jsx'
import TodoList from './components/TodoList.jsx'

function readAuth() {
  const token = localStorage.getItem('token')
  const email = localStorage.getItem('email')
  if (!token || !email) return null
  return { token, email }
}

export default function App() {
  const [auth, setAuth] = useState(readAuth)

  const handleAuth = (token, email) => {
    localStorage.setItem('token', token)
    localStorage.setItem('email', email)
    setAuth({ token, email })
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('email')
    setAuth(null)
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={auth ? <Navigate to="/" replace /> : <Login onAuth={handleAuth} />}
        />
        <Route
          path="/"
          element={
            auth ? (
              <TodoList auth={auth} onLogout={handleLogout} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route path="*" element={<Navigate to={auth ? '/' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  )
}
