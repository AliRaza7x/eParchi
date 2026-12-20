import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, fmtDate } from '../api.js'

const EMPTY = { name: '', phone: '', age: '', gender: '' }

export default function Patients() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const [text, setText] = useState(q)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState('')
  const [matches, setMatches] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    setText(q)
    setRows(null)
    api('/patients?q=' + encodeURIComponent(q)).then(setRows).catch(e => setError(e.message))
  }, [q])

  function search(e) {
    e.preventDefault()
    setParams(text ? { q: text } : {})
  }

  async function save(force) {
    setFormError('')
    try {
      const patient = await api('/patients', { method: 'POST', body: { ...form, age: Number(form.age), force } })
      navigate('/patients/' + patient.id + '?new=1')
    } catch (err) {
      if (err.status === 409) setMatches(err.data.matches)
      else setFormError(err.message)
    }
  }

  function submit(e) {
    e.preventDefault()
    if (!form.name || !form.phone || form.age === '' || !form.gender) {
      setFormError('Please fill in name, phone, age and gender')
      return
    }
    save(false)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Patients</h1>
          <div className="muted" style={{ marginTop: 4 }}>Search by name, phone number or Patient ID</div>
        </div>
        <button className="btn btn-primary" onClick={() => { setShowForm(true); setForm(EMPTY); setMatches(null); setFormError('') }}>+ Register patient</button>
      </div>

      <form onSubmit={search} style={{ display: 'flex', gap: 8, marginBottom: 16, maxWidth: 560 }}>
        <input className="input" placeholder="e.g. Ayesha, 0312-5567890 or P-1023" value={text} onChange={e => setText(e.target.value)} />
        <button className="btn">Search</button>
      </form>

      {error && <div className="alert error">{error}</div>}

      <div className="card table-wrap">
        <table>
          <thead><tr><th>Patient ID</th><th>Name</th><th>Phone</th><th>Age / Gender</th><th>Last visit</th><th>Total visits</th></tr></thead>
          <tbody>
            {rows && rows.map(p => (
              <tr key={p.id} className="click" onClick={() => navigate('/patients/' + p.id)}>
                <td className="mono">{p.patient_code}</td>
                <td><b>{p.name}</b></td>
                <td className="mono muted">{p.phone}</td>
                <td className="muted">{p.age} · {p.gender}</td>
                <td className="muted">{fmtDate(p.last_visit)}</td>
                <td>{p.total_visits}</td>
              </tr>
            ))}
            {rows && rows.length === 0 && <tr><td colSpan="6" className="muted">No patients found{q ? ` for "${q}"` : ''}.</td></tr>}
            {!rows && <tr><td colSpan="6" className="muted">Loading…</td></tr>}
          </tbody>
        </table>
      </div>
      {!q && rows && rows.length > 0 && <p className="muted small">Showing the 50 most recently registered patients.</p>}

      {showForm && (
        <div className="modal-bg" onClick={() => setShowForm(false)}>
          <form className="modal" onClick={e => e.stopPropagation()} onSubmit={submit}>
            <h2 style={{ fontSize: 20, marginBottom: 18 }}>Register patient</h2>
            {formError && <div className="alert error">{formError}</div>}
            {matches && (
              <div className="alert warn">
                <b>Possible duplicate.</b> These patients look similar:
                <ul style={{ margin: '8px 0', paddingLeft: 18 }}>
                  {matches.map(m => <li key={m.id}><a href={'/patients/' + m.id}>{m.patient_code} · {m.name}</a> · {m.phone}</li>)}
                </ul>
                Family members can share a phone number. If this is a different person, save anyway.
                <div style={{ marginTop: 10 }}><button type="button" className="btn btn-sm" onClick={() => save(true)}>Save as new patient</button></div>
              </div>
            )}
            <div className="field"><label htmlFor="n">Full name</label><input id="n" className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoFocus /></div>
            <div className="field"><label htmlFor="ph">Phone</label><input id="ph" className="input" placeholder="0300-1234567" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="form-grid">
              <div className="field"><label htmlFor="a">Age</label><input id="a" className="input" type="number" min="0" max="120" value={form.age} onChange={e => setForm({ ...form, age: e.target.value })} /></div>
              <div className="field"><label htmlFor="g">Gender</label>
                <select id="g" value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })}>
                  <option value="">Select</option><option>Male</option><option>Female</option><option>Other</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 6 }}>
              <button type="button" className="btn" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="btn btn-primary">Save patient</button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
