import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmtDate, fmtTime } from '../api.js'

function Stars({ value, onChange }) {
  return (
    <div className="stars" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n + ' stars'} className={n <= value ? 'on' : ''} onClick={() => onChange && onChange(n)} disabled={!onChange}>★</button>
      ))}
    </div>
  )
}

function FeedbackForm({ visit, onSaved }) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')

  async function send(e) {
    e.preventDefault()
    if (!rating) {
      setError('Choose 1 to 5 stars')
      return
    }
    try {
      await api('/portal/feedback', { method: 'POST', body: { visit_id: visit.id, rating, comment } })
      onSaved()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form onSubmit={send} className="feedback-box">
      <div className="card-title">How was this visit?</div>
      <Stars value={rating} onChange={setRating} />
      <textarea placeholder="Anything you would like to tell the clinic (optional)" value={comment} onChange={e => setComment(e.target.value)} />
      {error && <div className="alert error" style={{ margin: '8px 0 0' }}>{error}</div>}
      <button className="btn btn-sm btn-primary" style={{ marginTop: 8 }}>Send feedback</button>
    </form>
  )
}

export default function MyRecord() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [rating, setRating] = useState(null)
  const [thanks, setThanks] = useState('')

  function load() {
    api('/portal/me').then(setData).catch(e => setError(e.message))
  }

  useEffect(load, [])

  if (error) return <div className="alert error">{error}</div>
  if (!data) return <p className="muted">Loading your record…</p>

  const p = data.patient

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Patient portal</div>
          <h1>Salaam, {p.name.split(' ')[0]}</h1>
          <div className="muted" style={{ marginTop: 6 }}>Your clinic record. Only you and the clinic can see it.</div>
        </div>
        <Link to="/portal/appointments" className="btn btn-primary">Book an appointment</Link>
      </div>
      {thanks && <div className="alert success">{thanks}</div>}

      <div className="card card-pad" style={{ display: 'flex', gap: 28, flexWrap: 'wrap', marginBottom: 14 }}>
        <div><div className="card-title">Patient ID</div><div className="mono" style={{ fontSize: 16, marginTop: 4 }}>{p.patient_code}</div></div>
        <div><div className="card-title">Age / Gender</div><div style={{ marginTop: 4 }}>{p.age} · {p.gender}</div></div>
        <div><div className="card-title">Phone</div><div className="mono" style={{ marginTop: 4 }}>{p.phone}</div></div>
        <div><div className="card-title">Total visits</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{data.visits.length}</div></div>
        <div><div className="card-title">Next follow-up</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{data.next_followup ? fmtDate(data.next_followup.due_date) : '—'}</div></div>
      </div>

      <div className="card">
        <div className="card-pad" style={{ borderBottom: '1px solid var(--line)' }}><b>Visit history</b></div>
        {data.visits.map(v => (
          <div key={v.id} className="visit">
            <div style={{ width: 92, flex: 'none' }}>
              <div style={{ fontWeight: 600 }}>{fmtDate(v.visit_datetime)}</div>
              <div className="mono muted">{fmtTime(v.visit_datetime)}</div>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <b style={{ fontSize: 15 }}>{v.diagnosis || 'Visit'}</b>
                <span className="pill mint">{v.complaint_category}</span>
                <span className="muted small" style={{ marginLeft: 'auto' }}>{v.doctor}</span>
              </div>
              <div className="card-title" style={{ marginTop: 10 }}>Prescription</div>
              <div style={{ whiteSpace: 'pre-line', marginTop: 4 }}>{v.prescription || '—'}</div>
              {v.followup_due && <div style={{ marginTop: 10 }}><span className="pill due">Follow-up {fmtDate(v.followup_due)} · {v.followup_status}</span></div>}
              {v.rating
                ? <div style={{ marginTop: 10, display: 'flex', gap: 10, alignItems: 'center' }}><Stars value={v.rating} /><span className="muted small">{v.feedback_comment || 'Thank you for your feedback'}</span></div>
                : rating === v.id
                  ? <FeedbackForm visit={v} onSaved={() => { setRating(null); setThanks('Thank you. Your feedback was sent to the clinic.'); load() }} />
                  : <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setRating(v.id)}>Give feedback</button>}
            </div>
          </div>
        ))}
        {data.visits.length === 0 && <div className="card-pad muted">No visits yet.</div>}
      </div>
    </>
  )
}
