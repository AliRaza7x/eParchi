import { useState } from 'react'
import { api, homePage, markActive } from '../api.js'
import Logo from '../components/Logo.jsx'

export default function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice] = useState(() => {
    const message = sessionStorage.getItem('loginMessage')
    sessionStorage.removeItem('loginMessage')
    return message
  })
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const data = await api('/auth/login', { method: 'POST', body: { username, password } })
      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))
      markActive()
      window.location.href = homePage(data.user)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-side">
        <div style={{ position: 'relative', zIndex: 1 }}><Logo onDark size={40} /></div>
        <div style={{ position: 'relative', zIndex: 1, animation: 'fadeUp .8s var(--ease) both' }}>
          <div className="eyebrow" style={{ color: 'var(--soft)' }}>Clinic Intelligence</div>
          <h1 style={{ fontSize: 50, lineHeight: 1.05, color: '#fff' }}>Every patient's parchi,<br />never lost again.</h1>
          <p style={{ color: 'var(--soft)', fontSize: 16, maxWidth: 440, marginTop: 18, lineHeight: 1.6 }}>Searchable patient history, follow-ups, appointments, online consultations and live clinic insights, built for small clinics.</p>
        </div>
        <div style={{ position: 'relative', zIndex: 1, color: 'var(--soft)', fontSize: 13 }}>Clinic Intelligence &amp; Patient History System</div>
      </div>
      <div className="login-form">
        <form className="login-box" onSubmit={submit}>
          <h2 style={{ fontSize: 30 }}>Sign in</h2>
          <p className="muted" style={{ margin: '6px 0 24px' }}>Clinic staff use their clinic account. Patients use their Patient ID, for example P-0001.</p>
          {notice && <div className="alert warn">{notice}</div>}
          {error && <div className="alert error">{error}</div>}
          <div className="field">
            <label htmlFor="u">Username or Patient ID</label>
            <input id="u" className="input" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
          </div>
          <div className="field">
            <label htmlFor="p">Password</label>
            <input id="p" className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
          <button className="btn btn-primary" style={{ width: '100%', height: 44 }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  )
}
