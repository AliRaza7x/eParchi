import { useEffect, useState } from 'react'
import { api, fmtDate, fmtTime } from '../api.js'

export default function Audit() {
  const [rows, setRows] = useState(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    api('/audit').then(setRows).catch(e => setError(e.message))
  }, [])

  const q = text.trim().toLowerCase()
  const shown = (rows || []).filter(r => !q || [r.user_name, r.action, r.patient_name, r.patient_code].join(' ').toLowerCase().includes(q))

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Audit log</h1>
          <div className="muted" style={{ marginTop: 4 }}>Who opened or changed a patient record, and when. Latest 300 actions.</div>
        </div>
        <input className="input" style={{ maxWidth: 280 }} placeholder="Filter by user, action or patient" value={text} onChange={e => setText(e.target.value)} />
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>When</th><th>User</th><th>Action</th><th>Patient</th></tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id}>
                <td className="muted">{fmtDate(r.created_at)} <span className="mono">{fmtTime(r.created_at)}</span></td>
                <td><b>{r.user_name}</b> <span className="muted small" style={{ textTransform: 'capitalize' }}>{r.role}</span></td>
                <td>{r.action}</td>
                <td>{r.patient_name ? <>{r.patient_name} <span className="mono muted">{r.patient_code}</span></> : '—'}</td>
              </tr>
            ))}
            {rows && shown.length === 0 && <tr><td colSpan="4" className="muted">Nothing recorded yet.</td></tr>}
            {!rows && <tr><td colSpan="4" className="muted">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
