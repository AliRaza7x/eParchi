import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, fmtDate, followupStatus } from '../api.js'

const TABS = [['all', 'All'], ['overdue', 'Overdue'], ['today', 'Due today'], ['upcoming', 'Upcoming']]

export default function Followups() {
  const [status, setStatus] = useState('all')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function load() {
    api('/followups?status=' + status).then(setData).catch(e => setError(e.message))
  }

  useEffect(load, [status])

  async function cancel(e, f) {
    e.stopPropagation()
    const reason = window.prompt(`Cancel follow-up for ${f.name}? Enter a reason:`)
    if (!reason) return
    try {
      await api(`/followups/${f.id}/cancel`, { method: 'POST', body: { reason } })
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const counts = data?.counts || {}

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Follow-ups</h1>
          <div className="muted" style={{ marginTop: 4 }}>Patients the doctor asked to come back. Overdue first.</div>
        </div>
      </div>
      <div className="tabs" style={{ marginBottom: 16 }}>
        {TABS.map(([value, label]) => (
          <button key={value} className={'chip' + (status === value ? ' on' : '')} onClick={() => setStatus(value)}>
            {label}{value !== 'all' && counts[value] !== undefined ? ` · ${counts[value].toLocaleString()}` : ''}
          </button>
        ))}
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Patient</th><th>Phone</th><th>Last complaint</th><th>Due date</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data && data.items.map(f => {
              const s = followupStatus(f.days_overdue)
              return (
                <tr key={f.id} className="click" onClick={() => navigate('/patients/' + f.patient_id)}>
                  <td><b>{f.name}</b> <span className="mono muted">{f.patient_code}</span></td>
                  <td className="mono muted">{f.phone}</td>
                  <td className="muted">{f.complaint}</td>
                  <td className="muted">{fmtDate(f.due_date)}</td>
                  <td><span className={'pill ' + s.cls}>{s.label}</span></td>
                  <td style={{ textAlign: 'right' }}><button className="btn btn-sm btn-danger" onClick={e => cancel(e, f)}>Cancel</button></td>
                </tr>
              )
            })}
            {data && data.items.length === 0 && <tr><td colSpan="6" className="muted">Nothing here.</td></tr>}
            {!data && <tr><td colSpan="6" className="muted">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
      {data && data.items.length === 200 && <p className="muted small">Showing the first 200.</p>}
      <p className="muted small">A follow-up is marked completed automatically when the patient's next visit is recorded.</p>
    </>
  )
}
