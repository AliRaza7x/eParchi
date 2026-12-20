import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, fmtDay } from '../api.js'

const TABS = [['today', 'Today'], ['upcoming', 'Upcoming'], ['past', 'Past and cancelled']]
const STATUS_PILL = { booked: 'due', confirmed: 'ok', completed: 'neutral', cancelled: 'red' }

export default function Appointments() {
  const [when, setWhen] = useState('upcoming')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const navigate = useNavigate()

  function load() {
    api('/appointments?when=' + when).then(setData).catch(e => setError(e.message))
  }

  useEffect(load, [when])

  async function update(e, a, status) {
    e.stopPropagation()
    setError('')
    setMessage('')
    const body = { status }
    if (status === 'confirmed' && a.kind === 'online') {
      const link = window.prompt(`Video call link for ${a.name} (Google Meet, Zoom or WhatsApp):`, a.meeting_link || 'https://')
      if (!link) return
      body.meeting_link = link
    }
    if (status === 'cancelled' && !window.confirm(`Cancel ${a.name}'s appointment?`)) return
    try {
      await api('/appointments/' + a.id, { method: 'PATCH', body })
      setMessage(`${a.name}'s appointment is now ${status}.`)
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
          <h1>Appointments</h1>
          <div className="muted" style={{ marginTop: 4 }}>Booked by patients through the portal. Confirm online consultations by adding a video call link.</div>
        </div>
      </div>
      <div className="tabs" style={{ marginBottom: 16 }}>
        {TABS.map(([value, label]) => (
          <button key={value} className={'chip' + (when === value ? ' on' : '')} onClick={() => setWhen(value)}>
            {label}{counts[value] !== undefined ? ` · ${counts[value]}` : ''}
          </button>
        ))}
      </div>
      {counts.to_confirm > 0 && <div className="alert warn">{counts.to_confirm} upcoming appointment{counts.to_confirm > 1 ? 's' : ''} still waiting to be confirmed.</div>}
      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Time</th><th>Patient</th><th>Type</th><th>Reason</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data && data.items.map(a => {
              const open = a.status === 'booked' || a.status === 'confirmed'
              return (
                <tr key={a.id} className="click" onClick={() => navigate('/patients/' + a.patient_id)}>
                  <td>{fmtDay(a.appointment_date)}</td>
                  <td className="mono">{a.time}</td>
                  <td><b>{a.name}</b> <span className="mono muted">{a.patient_code}</span><div className="mono muted">{a.phone}</div></td>
                  <td>{a.kind === 'online' ? <span className="pill due">Online</span> : <span className="pill neutral">Clinic</span>}</td>
                  <td className="muted" style={{ maxWidth: 220 }}>{a.reason || '—'}</td>
                  <td>
                    <span className={'pill ' + STATUS_PILL[a.status]}>{a.status}</span>
                    {a.meeting_link && <div><a href={a.meeting_link} target="_blank" rel="noreferrer" className="small" onClick={e => e.stopPropagation()}>Video link</a></div>}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {a.status === 'booked' && <button className="btn btn-sm" onClick={e => update(e, a, 'confirmed')}>Confirm</button>}{' '}
                    {open && <button className="btn btn-sm" onClick={e => update(e, a, 'completed')}>Done</button>}{' '}
                    {open && <button className="btn btn-sm btn-danger" onClick={e => update(e, a, 'cancelled')}>Cancel</button>}
                  </td>
                </tr>
              )
            })}
            {data && data.items.length === 0 && <tr><td colSpan="7" className="muted">No appointments here.</td></tr>}
            {!data && <tr><td colSpan="7" className="muted">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  )
}
