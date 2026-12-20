import { useEffect, useState } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { api, fmtDate, fmtDay, fmtTime } from '../api.js'

const EMPTY = { complaint_category: '', diagnosis: '', prescription: '', notes: '', followup: '', followup_date: '' }

export default function PatientProfile() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState('')
  const [saved, setSaved] = useState(params.get('new') ? 'Patient registered.' : '')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('All')

  function load() {
    api('/patients/' + id).then(setData).catch(e => setError(e.message))
  }

  useEffect(load, [id])

  async function givePortalAccess() {
    const password = window.prompt(`Choose a portal password for ${data.patient.name} (at least 6 characters). Tell it to the patient:`)
    if (!password) return
    try {
      const result = await api(`/patients/${id}/portal`, { method: 'POST', body: { password } })
      setSaved(`Portal ready. The patient signs in with ${result.username} and the password you chose.`)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function submit(e) {
    e.preventDefault()
    setFormError('')
    if (!form.complaint_category) {
      setFormError('Choose a complaint category')
      return
    }
    const body = { complaint_category: form.complaint_category, diagnosis: form.diagnosis, prescription: form.prescription, notes: form.notes }
    if (form.followup === 'date') body.followup_date = form.followup_date || null
    else if (form.followup) body.followup_days = Number(form.followup)
    setBusy(true)
    try {
      await api(`/patients/${id}/visits`, { method: 'POST', body })
      setForm(EMPTY)
      setSaved('Visit saved and sent to the analytics pipeline.')
      load()
    } catch (err) {
      setFormError(err.message)
    }
    setBusy(false)
  }

  if (error) return <div className="alert error">{error}</div>
  if (!data) return <p className="muted">Loading patient…</p>

  const p = data.patient
  const visits = filter === 'All' ? data.visits : data.visits.filter(v => v.complaint_category === filter)
  const usedCategories = [...new Set(data.visits.map(v => v.complaint_category))]
  const initials = p.name.split(' ').map(w => w[0]).join('').slice(0, 2)

  return (
    <>
      <div className="muted small" style={{ marginBottom: 12 }}><Link to="/patients" style={{ color: 'var(--muted)' }}>Patients</Link> / {p.name}</div>
      {saved && <div className="alert success">{saved}</div>}

      <div className="card card-pad" style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14 }}>
        <span className="avatar" style={{ width: 54, height: 54, fontSize: 18 }}>{initials}</span>
        <div style={{ flex: '1 1 260px' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 24 }}>{p.name}</h1>
            <span className="pill neutral mono">{p.patient_code}</span>
          </div>
          <div className="muted" style={{ marginTop: 6, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <span>{p.gender}, {p.age}</span><span className="mono">{p.phone}</span><span>Registered {fmtDate(p.created_at)}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
          <div><div className="card-title">Total visits</div><div style={{ fontSize: 20, fontWeight: 700 }}>{data.visits.length}</div></div>
          <div><div className="card-title">Last visit</div><div style={{ fontSize: 20, fontWeight: 700 }}>{data.visits[0] ? fmtDate(data.visits[0].visit_datetime) : '—'}</div></div>
          <div><div className="card-title">Next follow-up</div><div style={{ fontSize: 20, fontWeight: 700, color: 'var(--forest)' }}>{data.next_followup ? fmtDate(data.next_followup.due_date) : '—'}</div></div>
        </div>
      </div>

      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="card" style={{ flex: '2 1 520px' }}>
          <div className="card-pad" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--line)' }}>
            <b>Visit history</b>
            <div className="tabs">
              {['All', ...usedCategories].map(c => <button key={c} className={'chip' + (filter === c ? ' on' : '')} onClick={() => setFilter(c)}>{c}</button>)}
            </div>
          </div>
          {visits.map(v => (
            <div key={v.id} className="visit">
              <div style={{ width: 92, flex: 'none' }}>
                <div style={{ fontWeight: 600 }}>{fmtDate(v.visit_datetime)}</div>
                <div className="mono muted">{fmtTime(v.visit_datetime)}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <b style={{ fontSize: 15 }}>{v.diagnosis || 'No diagnosis recorded'}</b>
                  <span className="pill mint">{v.complaint_category}</span>
                  <span className="muted small" style={{ marginLeft: 'auto' }}>{v.recorded_by_name}</span>
                </div>
                <div className="form-grid" style={{ marginTop: 10 }}>
                  <div><div className="card-title">Prescription</div><div style={{ whiteSpace: 'pre-line', marginTop: 4 }}>{v.prescription || '—'}</div></div>
                  <div><div className="card-title">Private note</div><div style={{ whiteSpace: 'pre-line', marginTop: 4 }}>{v.notes || '—'}</div></div>
                </div>
                {v.followup_due && (
                  <div style={{ marginTop: 10 }}>
                    <span className={'pill ' + (v.followup_status === 'completed' ? 'ok' : v.followup_status === 'cancelled' ? 'neutral' : 'due')}>
                      Follow-up {fmtDate(v.followup_due)} · {v.followup_status}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
          {visits.length === 0 && <div className="card-pad muted">No visits yet. Record the first visit on the right.</div>}
        </div>

        <form className="card card-pad" onSubmit={submit}>
          <b>Record visit</b>
          <div className="muted small" style={{ margin: '4px 0 16px' }}>Date and time are captured automatically.</div>
          {formError && <div className="alert error">{formError}</div>}
          <div className="field">
            <label>Complaint category</label>
            <div className="chips">
              {data.categories.map(c => <button type="button" key={c} className={'chip' + (form.complaint_category === c ? ' on' : '')} onClick={() => setForm({ ...form, complaint_category: c })}>{c}</button>)}
            </div>
          </div>
          <div className="field"><label htmlFor="dx">Diagnosis</label><input id="dx" className="input" value={form.diagnosis} onChange={e => setForm({ ...form, diagnosis: e.target.value })} /></div>
          <div className="field"><label htmlFor="rx">Prescription</label><textarea id="rx" value={form.prescription} onChange={e => setForm({ ...form, prescription: e.target.value })} /></div>
          <div className="field"><label htmlFor="nt">Private note</label><textarea id="nt" placeholder="Visible to clinic staff only" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="field">
            <label>Follow-up</label>
            <div className="chips">
              {[['', 'None'], ['7', '7 days'], ['14', '14 days'], ['30', '30 days'], ['date', 'Pick date']].map(([value, text]) => (
                <button type="button" key={value} className={'chip' + (form.followup === value ? ' on' : '')} onClick={() => setForm({ ...form, followup: value })}>{text}</button>
              ))}
            </div>
            {form.followup === 'date' && <input className="input" type="date" style={{ marginTop: 8 }} value={form.followup_date} onChange={e => setForm({ ...form, followup_date: e.target.value })} />}
          </div>
          <button className="btn btn-primary" style={{ width: '100%', height: 44 }} disabled={busy}>{busy ? 'Saving…' : 'Save visit'}</button>
        </form>
      </div>

      <div className="row" style={{ alignItems: 'flex-start', marginTop: 16 }}>
        <div className="card card-pad">
          <b>Patient portal</b>
          <div className="muted small" style={{ margin: '4px 0 12px' }}>Lets the patient see their visits, book appointments and give feedback. Private notes are never shown.</div>
          {data.portal
            ? <div style={{ marginBottom: 12 }}>Signs in as <span className="mono">{p.patient_code}</span> <span className={'pill ' + (data.portal.active ? 'ok' : 'neutral')}>{data.portal.active ? 'Active' : 'Off'}</span></div>
            : <div className="muted" style={{ marginBottom: 12 }}>No portal access yet.</div>}
          <button className="btn btn-sm" onClick={givePortalAccess}>{data.portal ? 'Reset portal password' : 'Give portal access'}</button>
        </div>
        <div className="card card-pad">
          <b>Appointments</b>
          {data.appointments.map(a => (
            <div key={a.id} className="legend-row static">
              <span style={{ flex: 1 }}>{fmtDay(a.appointment_date)} <span className="mono muted">{a.time}</span></span>
              <span className="muted small">{a.kind === 'online' ? 'Online' : 'Clinic'}</span>
              <span className="pill neutral">{a.status}</span>
            </div>
          ))}
          {data.appointments.length === 0 && <div className="muted" style={{ marginTop: 8 }}>No appointments booked.</div>}
        </div>
      </div>
    </>
  )
}
