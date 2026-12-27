import { useState } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { pibase } from '../lib/pibase'
import { T, C } from '../lib/tokens'

export default function Login() {
  const router = useRouter()
  const [tab, setTab] = useState('login') // login | signup
  const [email, setEmail] = useState('')
  const [password, setPass] = useState('')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  const handleLogin = async () => {
    if (!pibase) {
      setError('PIBASE is not configured.')
      return
    }
    if (!email || !password) {
      setError('Email and password required')
      return
    }
    setLoading(true)
    setError(null)
    const { error } = await pibase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) {
      setError(error.message)
      return
    }
    router.push('/')
  }

  const handleSignup = async () => {
    if (!pibase) {
      setError('PIBASE is not configured.')
      return
    }
    if (!email || !password || !name) {
      setError('All fields required')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }
    setLoading(true)
    setError(null)
    const { error } = await pibase.auth.signUp({
      email,
      password,
      options: { data: { full_name: name } },
    })
    setLoading(false)
    if (error) {
      setError(error.message)
      return
    }
    setSuccess('Account created! Check your email to confirm, then log in.')
    setTab('login')
  }

  const handleKey = (e) => {
    if (e.key === 'Enter') tab === 'login' ? handleLogin() : handleSignup()
  }

  return (
    <>
      <Head>
        <title>EHS Studio Manager</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=Cormorant+Garamond:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </Head>
      <div
        className="login-shell"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        <div style={{ width: '100%', maxWidth: 400 }}>
          {/* Logo */}
          <div className="login-brand">
            <strong>Ellie&apos;s Heartstrings</strong>
            <span>Studio Manager</span>
          </div>

          {/* Card */}
          <div
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              borderRadius: 16,
              padding: 32,
              boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
            }}
          >
            {/* Tabs */}
            <div style={{ display: 'flex', marginBottom: 28, background: C.surface2, borderRadius: 12, padding: 3 }}>
              {[
                ['login', 'Log in'],
                ['signup', 'Create account'],
              ].map(([t, l]) => (
                <button
                  key={t}
                  onClick={() => {
                    setTab(t)
                    setError(null)
                    setSuccess(null)
                  }}
                  style={{
                    flex: 1,
                    padding: '8px 0',
                    borderRadius: 8,
                    border: 'none',
                    background: tab === t ? C.surface : 'transparent',
                    color: C.text,
                    fontWeight: tab === t ? 500 : 400,
                    fontSize: 13.5,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    transition: 'all 0.12s',
                  }}
                >
                  {l}
                </button>
              ))}
            </div>

            {success && (
              <div
                style={{
                  background: C.greenBg,
                  border: `1px solid ${C.green}33`,
                  borderRadius: 12,
                  padding: '12px 16px',
                  marginBottom: 20,
                  fontSize: 13.5,
                  color: C.green,
                }}
              >
                {success}
              </div>
            )}

            {error && (
              <div
                style={{
                  background: C.redBg,
                  border: `1px solid ${C.red}33`,
                  borderRadius: 12,
                  padding: '12px 16px',
                  marginBottom: 20,
                  fontSize: 13.5,
                  color: C.red,
                }}
              >
                {error}
              </div>
            )}

            {tab === 'signup' && (
              <div style={T.formGroup}>
                <label style={T.formLabel}>Full name</label>
                <input
                  style={T.formInput}
                  placeholder="Ellie Heartstrings"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={handleKey}
                  autoFocus
                />
              </div>
            )}

            <div style={T.formGroup}>
              <label style={T.formLabel}>Email</label>
              <input
                style={T.formInput}
                type="email"
                placeholder="ellie@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={handleKey}
                autoFocus={tab === 'login'}
              />
            </div>

            <div style={{ ...T.formGroup, marginBottom: 24 }}>
              <label style={T.formLabel}>Password</label>
              <input
                style={T.formInput}
                type="password"
                placeholder={tab === 'signup' ? 'Min. 6 characters' : '••••••••'}
                value={password}
                onChange={(e) => setPass(e.target.value)}
                onKeyDown={handleKey}
              />
            </div>

            <button
              onClick={tab === 'login' ? handleLogin : handleSignup}
              disabled={loading}
              style={{
                ...T.btnPrimary,
                width: '100%',
                justifyContent: 'center',
                padding: '12px 0',
                fontSize: 14.5,
                opacity: loading ? 0.6 : 1,
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? 'Please wait...' : tab === 'login' ? 'Log in' : 'Create account'}
            </button>
          </div>

          <div className="login-foot">Family, maternity and newborn photography in Linden, NJ</div>
        </div>
      </div>
    </>
  )
}
