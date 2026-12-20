import { useEffect, useState } from 'react'
import { api, getUser } from '../api.js'

const EMPTY = { id: null, question: '', answer: '' }

export default function Faqs() {
  const [faqs, setFaqs] = useState(null)
  const [open, setOpen] = useState(null)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const canEdit = ['doctor', 'admin'].includes(getUser().role)

  function load() {
    api('/faqs').then(setFaqs).catch(e => setError(e.message))
  }

  useEffect(load, [])

  async function save(e) {
    e.preventDefault()
    setError('')
    try {
      const body = { question: form.question, answer: form.answer }
      if (form.id) await api('/faqs/' + form.id, { method: 'PUT', body })
      else await api('/faqs', { method: 'POST', body })
      setForm(EMPTY)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(faq) {
    if (!window.confirm('Delete this question?')) return
    try {
      await api('/faqs/' + faq.id, { method: 'DELETE' })
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Frequently asked questions</h1>
          <div className="muted" style={{ marginTop: 4 }}>{canEdit ? 'Patients see these answers in their portal.' : 'Quick answers about the clinic.'}</div>
        </div>
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="card" style={{ flex: '2 1 520px' }}>
          {faqs && faqs.map(f => (
            <div key={f.id} className="faq">
              <button className="faq-q" onClick={() => setOpen(open === f.id ? null : f.id)} aria-expanded={open === f.id}>
                <span>{f.question}</span><span className="muted">{open === f.id ? '−' : '+'}</span>
              </button>
              {open === f.id && (
                <div className="faq-a">
                  <div style={{ whiteSpace: 'pre-line' }}>{f.answer}</div>
                  {canEdit && (
                    <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm" onClick={() => setForm(f)}>Edit</button>
                      <button className="btn btn-sm btn-danger" onClick={() => remove(f)}>Delete</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {faqs && faqs.length === 0 && <div className="card-pad muted">No questions yet.</div>}
          {!faqs && <div className="card-pad muted">Loading…</div>}
        </div>

        {canEdit && (
          <form className="card card-pad" onSubmit={save}>
            <b>{form.id ? 'Edit question' : 'Add question'}</b>
            <div className="field" style={{ marginTop: 14 }}><label htmlFor="fq">Question</label><input id="fq" className="input" value={form.question} onChange={e => setForm({ ...form, question: e.target.value })} required /></div>
            <div className="field"><label htmlFor="fa">Answer</label><textarea id="fa" style={{ height: 120 }} value={form.answer} onChange={e => setForm({ ...form, answer: e.target.value })} required /></div>
            <div style={{ display: 'flex', gap: 8 }}>
              {form.id && <button type="button" className="btn" onClick={() => setForm(EMPTY)}>Cancel</button>}
              <button className="btn btn-primary" style={{ flex: 1 }}>{form.id ? 'Save changes' : 'Add question'}</button>
            </div>
          </form>
        )}
      </div>
    </>
  )
}
