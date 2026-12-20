import { useEffect, useState } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { logout, markActive, isIdle, IDLE_MINUTES } from '../api.js'
import Logo from './Logo.jsx'

const ICONS = {
  dashboard: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></svg>,
  patients: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="8" r="4" /><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 11h5M19.5 8.5v5" /></svg>,
  followups: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  calendar: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  record: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 3h9l4 4v14H6z" /><path d="M9 12h7M9 16h5M14 3v5h5" /></svg>,
  faq: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" /></svg>,
  audit: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>,
  users: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>
}

const LINKS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', roles: ['doctor', 'admin'] },
  { to: '/patients', label: 'Patients', icon: 'patients', roles: ['doctor', 'staff'] },
  { to: '/appointments', label: 'Appointments', icon: 'calendar', roles: ['doctor', 'staff'] },
  { to: '/followups', label: 'Follow-ups', icon: 'followups', roles: ['doctor', 'staff'] },
  { to: '/portal', label: 'My record', icon: 'record', roles: ['patient'], end: true },
  { to: '/portal/appointments', label: 'Appointments', icon: 'calendar', roles: ['patient'] },
  { to: '/faqs', label: 'FAQs', icon: 'faq', roles: ['doctor', 'admin', 'staff', 'patient'] },
  { to: '/users', label: 'Users', icon: 'users', roles: ['admin'] },
  { to: '/audit', label: 'Audit log', icon: 'audit', roles: ['admin'] }
]

export default function Layout({ user, children }) {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const initials = user.full_name.replace('Dr. ', '').split(' ').map(w => w[0]).join('').slice(0, 2)
  const canSearch = user.role === 'doctor' || user.role === 'staff'

  useEffect(() => {
    markActive()
    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart']
    events.forEach(e => window.addEventListener(e, markActive))
    const timer = setInterval(() => {
      if (isIdle()) logout(`You were signed out after ${IDLE_MINUTES} minutes of inactivity.`)
    }, 30000)
    return () => {
      events.forEach(e => window.removeEventListener(e, markActive))
      clearInterval(timer)
    }
  }, [])

  function search(e) {
    e.preventDefault()
    navigate('/patients?q=' + encodeURIComponent(q))
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Logo onDark /></div>
        {LINKS.filter(l => l.roles.includes(user.role)).map(l => (
          <NavLink key={l.to} to={l.to} end={l.end} className="nav-link">{ICONS[l.icon]}{l.label}</NavLink>
        ))}
        <div className="side-foot">
          <span className="avatar">{initials}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 13, color: '#fff' }}>{user.full_name}</div>
            <div style={{ fontSize: 12, color: 'var(--soft)', textTransform: 'capitalize' }}>{user.role}</div>
          </div>
          <button onClick={() => logout()}>Log out</button>
        </div>
      </aside>
      <div className="main">
        {canSearch && (
          <div className="topbar">
            <form onSubmit={search}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
              <input className="input" aria-label="Search patients" placeholder="Search patient by name, phone or P-ID" value={q} onChange={e => setQ(e.target.value)} />
            </form>
          </div>
        )}
        <div className="content page" key={location.pathname}>{children}</div>
      </div>
    </div>
  )
}
