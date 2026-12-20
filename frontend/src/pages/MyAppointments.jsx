import { useEffect, useState } from 'react'
import { api, fmtDay, todayISO } from '../api.js'

const STATUS_PILL = { booked: 'due', confirmed: 'ok', completed: 'neutral', cancelled: 'red' }
const STATUS_TEXT = {
  booked: 'Waiting for the clinic to confirm',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled'
}

export default function MyAppointments() {
  const [data, setData] = useState(null)
  const [date, setDate] = useState(todayISO())
  const [slots, setSlots] = useState(null)
  const [form, setForm] = useState({ time: '', kind: 'clinic', reason: '' })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function load() {
    api('/portal/appointments').then(setData).catch(e => setError(e.message))
  }

  function loadSlots() {
    setSlots(null)
    setForm(f => ({ ...f, time: '' }))
    api('/portal/slots?date=' + date).then(d => setSlots(d.slots)).catch(e => setError(e.message))
  }

  useEffect(load, [])
  useEffect(loadSlots, [date])

  async function book(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    if (!form.time) {
      setError('Pick a time')
      return
    }
    try {
      await api('/portal/appointments', { method: 'POST', body: { date, ...form } })
      setMessage(`Booked for ${fmtDay(date)} at ${form.time}. The clinic will confirm it soon.`)
      setForm({ time: '', kind: 'clinic', reason: '' })
      load()
      loadSlots()
    } catch (err) {
      setError(err.message)
    }
  }

  async function cancel(a) {
    if (!window.confirm(`Cancel your appointment on ${fmtDay(a.appointment_date)} at ${a.time}?`)) return
    try {
      await api(`/portal/appointments/${a.id}/cancel`, { method: 'POST' })
      setMessage('Appointment cancelled.')
      load()
      loadSlots()
    } catch (err) {
      setError(err.message)
    }
  }

  const maxDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  const isSunday = new Date(date + 'T00:00').getDay() === 0

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Patient portal</div>
          <h1>Appointments</h1>
          <div className="muted" style={{ marginTop: 4 }}>Book a clinic visit{data?.online_enabled ? ' or an online consultation' : ''}, up to 30 days ahead.</div>
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}

      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="card" style={{ flex: '2 1 480px' }}>
          <div className="card-pad" style={{ borderBottom: '1px solid var(--line)' }}><b>My appointments</b></div>
          {data && data.items.map(a => (
            <div key={a.id} className="visit">
              <div style={{ width: 120, flex: 'none' }}>
                <div style={{ fontWeight: 600 }}>{fmtDay(a.appointment_date)}</div>
                <div className="mono muted">{a.time}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <b>{a.kind === 'online' ? 'Online consultation' : 'Clinic visit'}</b>
                  <span className={'pill ' + STATUS_PILL[a.status]}>{STATUS_TEXT[a.status]}</span>
                </div>
                {a.reason && <div className="muted" style={{ marginTop: 6 }}>{a.reason}</div>}
                {a.meeting_link && a.status === 'confirmed' && <a className="btn btn-sm btn-primary" style={{ marginTop: 10 }} href={a.meeting_link} target="_blank" rel="noreferrer">Join video call</a>}
              </div>
              {(a.status === 'booked' || a.status === 'confirmed') && a.appointment_date >= todayISO() && (
                <button className="btn btn-sm btn-danger" onClick={() => cancel(a)}>Cancel</button>
              )}
            </div>
          ))}
          {data && data.items.length === 0 && <div className="card-pad muted">You have no appointments yet.</div>}
          {!data && <div className="card-pad muted">Loading…</div>}
        </div>

        <form className="card card-pad" onSubmit={book}>
          <b>Book an appointment</b>
          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor="d">Date</label>
            <input id="d" className="input" type="date" min={todayISO()} max={maxDate} value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div className="field">
            <label>Time</label>
            {isSunday && <div className="muted small">The clinic is closed on Sundays.</div>}
            {!isSunday && slots && slots.length === 0 && <div className="muted small">No free times on this day. Try another date.</div>}
            {!slots && <div className="muted small">Loading times…</div>}
            <div className="chips">
              {slots && slots.map(s => (
                <button type="button" key={s} className={'chip' + (form.time === s ? ' on' : '')} onClick={() => setForm({ ...form, time: s })}>{s}</button>
              ))}
            </div>
          </div>
          {data?.online_enabled && (
            <div className="field">
              <label>Type</label>
              <div className="chips">
                <button type="button" className={'chip' + (form.kind === 'clinic' ? ' on' : '')} onClick={() => setForm({ ...form, kind: 'clinic' })}>Clinic visit</button>
                <button type="button" className={'chip' + (form.kind === 'online' ? ' on' : '')} onClick={() => setForm({ ...form, kind: 'online' })}>Online consultation</button>
              </div>
            </div>
          )}
          <div className="field">
            <label htmlFor="r">Reason (optional)</label>
            <textarea id="r" placeholder="e.g. fever for two days" value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} />
          </div>
          <button className="btn btn-primary" style={{ width: '100%' }}>Book</button>
        </form>
      </div>
    </>
  )
}
