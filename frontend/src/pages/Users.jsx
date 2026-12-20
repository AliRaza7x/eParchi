import { useEffect, useState } from 'react'
import { api, fmtDate, getUser } from '../api.js'

const EMPTY = { full_name: '', username: '', password: '', role: 'staff' }

export default function Users() {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const me = getUser()

  function load() {
    api('/users').then(setUsers).catch(e => setError(e.message))
  }

  useEffect(load, [])

  async function create(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    try {
      const user = await api('/users', { method: 'POST', body: form })
      setForm(EMPTY)
      setMessage(`Account created for ${user.full_name}. Username: ${user.username}`)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function update(user, changes, note) {
    setError('')
    setMessage('')
    try {
      await api('/users/' + user.id, { method: 'PATCH', body: changes })
      setMessage(note)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  function resetPassword(user) {
    const password = window.prompt(`New password for ${user.full_name} (at least 6 characters):`)
    if (password) update(user, { password }, `Password reset for ${user.full_name}.`)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users</h1>
          <div className="muted" style={{ marginTop: 4 }}>Clinic accounts and what each person can access</div>
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}

      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="card table-wrap" style={{ flex: '2 1 840px' }}>
          <table>
            <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Created</th><th></th></tr></thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id}>
                  <td><b>{u.full_name}</b></td>
                  <td className="mono muted">{u.username}</td>
                  <td>
                    <select value={u.role} disabled={u.id === me.id} style={{ height: 32, width: 110 }} onChange={e => update(u, { role: e.target.value }, `${u.full_name} is now ${e.target.value}.`)}>
                      <option value="doctor">Doctor</option><option value="staff">Staff</option><option value="admin">Admin</option>
                    </select>
                  </td>
                  <td><span className={'pill ' + (u.active ? 'ok' : 'neutral')}>{u.active ? 'Active' : 'Deactivated'}</span></td>
                  <td className="muted">{fmtDate(u.created_at)}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-sm" onClick={() => resetPassword(u)}>Reset password</button>{' '}
                    {u.id !== me.id && (
                      <button className={'btn btn-sm' + (u.active ? ' btn-danger' : '')} onClick={() => update(u, { active: !u.active }, `${u.full_name} ${u.active ? 'deactivated' : 'reactivated'}.`)}>
                        {u.active ? 'Deactivate' : 'Reactivate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form className="card card-pad" onSubmit={create}>
          <b>Add user</b>
          <div className="muted small" style={{ margin: '4px 0 16px' }}>Doctors record visits and see the dashboard. Staff register patients and manage follow-ups. Admins manage users.</div>
          <div className="field"><label htmlFor="fn">Full name</label><input id="fn" className="input" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} required /></div>
          <div className="field"><label htmlFor="un">Username</label><input id="un" className="input" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} required /></div>
          <div className="field"><label htmlFor="pw">Password</label><input id="pw" className="input" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required /></div>
          <div className="field"><label htmlFor="rl">Role</label>
            <select id="rl" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
              <option value="staff">Staff</option><option value="doctor">Doctor</option><option value="admin">Admin</option>
            </select>
          </div>
          <button className="btn btn-primary" style={{ width: '100%' }}>Create account</button>
        </form>
      </div>
    </>
  )
}
