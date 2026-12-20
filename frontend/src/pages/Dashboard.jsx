import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, fmtDate, fmtTime, getUser } from '../api.js'
import { CountUp, Reveal } from '../motion.jsx'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
const HEAT = ['#EEF2F7', '#DCE5F0', '#B7C8DC', '#8AA3C0', '#4F6E8F', '#1D2D44']
const MIX = ['#1D2D44', '#3E5C76', '#6F8CAB', '#9DB3CD', '#C3D0E2', '#E3E9F1']
const RANGES = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']]

function hourLabel(h) {
  return (h % 12 || 12) + (h >= 12 ? ' pm' : ' am')
}

function dayLabel(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })
}

function arc(r1, r2, a0, a1) {
  const p = (r, a) => [80 + r * Math.cos(a), 80 + r * Math.sin(a)]
  const large = a1 - a0 > Math.PI ? 1 : 0
  const [x0, y0] = p(r2, a0), [x1, y1] = p(r2, a1), [x2, y2] = p(r1, a1), [x3, y3] = p(r1, a0)
  return `M${x0} ${y0} A${r2} ${r2} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${r1} ${r1} 0 ${large} 0 ${x3} ${y3} Z`
}

function useTip() {
  const ref = useRef(null)
  const [tip, setTip] = useState(null)
  function show(e, content) {
    const box = ref.current.getBoundingClientRect()
    const target = e.currentTarget.getBoundingClientRect()
    setTip({ x: target.left + target.width / 2 - box.left, y: target.top - box.top, content })
  }
  return { ref, tip, show, hide: () => setTip(null) }
}

export default function Dashboard() {
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [category, setCategory] = useState(null)
  const [selectedDay, setSelectedDay] = useState(null)
  const [dayDetail, setDayDetail] = useState(null)
  const [cell, setCell] = useState(null)
  const barTip = useTip()
  const heatTip = useTip()
  const donutTip = useTip()
  const user = getUser()
  const navigate = useNavigate()

  useEffect(() => {
    setData(null)
    setSelectedDay(null)
    setDayDetail(null)
    setCategory(null)
    api('/dashboard?days=' + days).then(setData).catch(e => setError(e.message))
  }, [days])

  useEffect(() => {
    if (!selectedDay) return
    setDayDetail(null)
    api('/dashboard/day?date=' + selectedDay).then(setDayDetail).catch(e => setError(e.message))
  }, [selectedDay])

  if (error) return <div className="alert error">{error}</div>
  if (!data) return <p className="muted">Loading dashboard…</p>

  const byDayCat = {}
  data.daily_categories.forEach(r => { byDayCat[r.day + '|' + r.category] = r.visits })
  const series = data.daily.map(d => ({ ...d, value: category ? byDayCat[d.day + '|' + category] || 0 : d.visits }))
  const maxDaily = Math.max(1, ...series.map(d => d.value))
  const avgDaily = Math.round(series.reduce((s, d) => s + d.value, 0) / series.length)
  const focus = series.find(d => d.day === selectedDay) || series[series.length - 1]

  const peakMap = {}
  data.peak.forEach(p => { peakMap[p.dow + '-' + p.hour] = p.visits })
  const maxPeak = Math.max(1, ...data.peak.map(p => p.visits))
  const busiest = data.peak.reduce((b, p) => (p.visits > (b?.visits || 0) ? p : b), null)

  const totalMix = data.complaints.reduce((s, c) => s + c.visits, 0) || 1
  let angle = -Math.PI / 2
  const slices = data.complaints.map((c, i) => {
    const a0 = angle
    angle += (c.visits / totalMix) * Math.PI * 2
    return { ...c, color: MIX[i % MIX.length], d: arc(48, 74, a0, angle - 0.012), pct: Math.round((c.visits / totalMix) * 100) }
  })
  const activeSlice = slices.find(s => s.category === category)

  const returning = data.period.visits - data.period.new
  const f = data.followups
  const completion = f.completed ? Math.round((f.on_time / f.completed) * 100) : 0
  const maxFreq = Math.max(1, ...data.frequency.map(x => x.patients))
  const name = user.full_name.startsWith('Dr.') ? 'Dr. ' + user.full_name.split(' ').pop() : user.full_name.split(' ')[0]

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Clinic intelligence</div>
          <h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, {name}</h1>
          <div className="muted" style={{ marginTop: 8 }}>
            {fmtDate(new Date())} · Analytics updated {data.last_event_at ? fmtTime(data.last_event_at) : 'never'} · {data.total_events.toLocaleString()} events processed
            <div className="small" style={{ marginTop: 4 }}>Past days come from the nightly Airflow run{data.stats_built_at ? ` (last built ${fmtDate(data.stats_built_at)} ${fmtTime(data.stats_built_at)})` : ' (not built yet)'}. Today is live.</div>
          </div>
        </div>
        <div className="seg light" role="group" aria-label="Date range">
          {RANGES.map(([d, label]) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{label}</button>)}
        </div>
      </div>

      <div className="grid kpis" style={{ marginBottom: 16 }}>
        <Reveal><div className="card card-pad hero">
          <div className="card-title">Today's patients</div>
          <div className="kpi-num"><CountUp value={data.today.visits} /></div>
          <div className="small" style={{ marginTop: 10, color: 'var(--soft)' }}>{data.today.new} new · {data.today.returning} returning</div>
        </div></Reveal>
        <Reveal delay={70}><div className="card card-pad lift">
          <div className="card-title">Visits · last {days} days</div>
          <div className="kpi-num"><CountUp value={data.period.visits} /></div>
          <div className="small muted" style={{ marginTop: 10 }}>{data.period.patients.toLocaleString()} unique patients</div>
        </div></Reveal>
        <Reveal delay={140}><div className="card card-pad lift">
          <div className="card-title">Returning patients</div>
          <div className="kpi-num"><CountUp value={data.period.visits ? Math.round((returning / data.period.visits) * 100) : 0} suffix="%" /></div>
          <div className="small muted" style={{ marginTop: 10 }}>{data.period.new.toLocaleString()} new · {returning.toLocaleString()} returning</div>
        </div></Reveal>
        <Reveal delay={210}><div className="card card-pad lift">
          <div className="card-title">Follow-ups due</div>
          <div className="kpi-num"><CountUp value={f.overdue + f.due_today} /></div>
          <div className="small" style={{ marginTop: 10 }}><span style={{ color: 'var(--red)' }}>{f.overdue.toLocaleString()} overdue</span> · {f.due_today} due today</div>
        </div></Reveal>
      </div>

      <div className="row" style={{ marginBottom: 16, alignItems: 'stretch' }}>
        <Reveal style={{ flex: '2 1 560px', minWidth: 0 }}>
          <div className="card card-pad dark chart" ref={barTip.ref} style={{ height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div className="display" style={{ fontSize: 18, color: '#fff' }}>Patient visits{category ? ` · ${category}` : ''}</div>
                <div className="small muted" style={{ marginTop: 2 }}>Hover a bar for details, click it for that day's breakdown</div>
              </div>
              {category && <button className="btn btn-sm" onClick={() => setCategory(null)}>Clear filter</button>}
            </div>
            <div style={{ display: 'flex', gap: 28, marginTop: 18, flexWrap: 'wrap' }}>
              <div><div className="card-title">{selectedDay ? 'Selected day' : 'Today'}</div><div className="display" style={{ fontSize: 26, color: '#fff' }}>{focus.value.toLocaleString()} <span style={{ fontSize: 14, color: 'var(--soft)' }}>{dayLabel(focus.day)}</span></div></div>
              <div><div className="card-title">Daily average</div><div className="display" style={{ fontSize: 26, color: '#fff' }}>{avgDaily.toLocaleString()}</div></div>
              <div><div className="card-title">Peak day</div><div className="display" style={{ fontSize: 26, color: '#fff' }}>{maxDaily.toLocaleString()}</div></div>
            </div>
            <div className="bars" style={{ gap: days > 90 ? 0 : days > 30 ? 2 : 5 }} key={days + (category || '')}>
              {series.map((d, i) => (
                <div
                  key={d.day}
                  className="bar-col"
                  onMouseEnter={e => barTip.show(e, <><b>{d.value.toLocaleString()} visits</b><div className="muted">{dayLabel(d.day)}{!category && ` · ${d.new} new, ${d.visits - d.new} returning`}</div></>)}
                  onMouseLeave={barTip.hide}
                  onClick={() => setSelectedDay(d.day === selectedDay ? null : d.day)}
                >
                  <div className={'bar' + (d.day === selectedDay ? ' sel' : selectedDay ? ' dim' : '')} style={{ height: Math.max(2, (d.value / maxDaily) * 100) + '%', animationDelay: Math.min(i * 12, 500) + 'ms' }} />
                </div>
              ))}
            </div>
            {barTip.tip && <div className="tip" style={{ left: barTip.tip.x, top: barTip.tip.y }}>{barTip.tip.content}</div>}
            <div className="axis"><span>{fmtDate(series[0].day)}</span><span>{fmtDate(series[Math.floor(series.length / 2)].day)}</span><span>Today</span></div>

            {selectedDay && (
              <div className="detail" key={selectedDay}>
                {!dayDetail && <div className="muted">Loading {dayLabel(selectedDay)}…</div>}
                {dayDetail && <>
                  <div><div className="card-title">Visits</div><div className="display" style={{ fontSize: 22, color: '#fff' }}>{dayDetail.visits}</div><div className="small muted">{dayDetail.new} new · {dayDetail.returning} returning</div></div>
                  <div><div className="card-title">Follow-ups</div><div className="display" style={{ fontSize: 22, color: '#fff' }}>{dayDetail.followups.created}</div><div className="small muted">set · {dayDetail.followups.completed} completed</div></div>
                  <div><div className="card-title">Top complaint</div><div className="display" style={{ fontSize: 22, color: '#fff' }}>{dayDetail.complaints[0]?.category || '—'}</div><div className="small muted">{dayDetail.complaints[0] ? `${dayDetail.complaints[0].visits} visits` : ''}</div></div>
                  <div>
                    <div className="card-title">By hour</div>
                    <div className="mini-bars">
                      {HOURS.map(h => {
                        const v = dayDetail.hours.find(x => x.hour === h)?.visits || 0
                        const m = Math.max(1, ...dayDetail.hours.map(x => x.visits))
                        return <div key={h} title={`${hourLabel(h)}: ${v}`} style={{ height: Math.max(3, (v / m) * 100) + '%' }} />
                      })}
                    </div>
                  </div>
                </>}
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={80}>
          <div className="card card-pad chart" ref={donutTip.ref} style={{ height: '100%' }}>
            <div className="display" style={{ fontSize: 18 }}>Complaint mix</div>
            <div className="small muted" style={{ marginTop: 2 }}>Click a category to filter the visits chart</div>
            <div className="donut-wrap">
              <svg className="donut" width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="Complaint mix donut chart">
                {slices.map(s => (
                  <path
                    key={s.category}
                    d={s.d}
                    fill={s.color}
                    className={category === s.category ? 'sel' : category ? 'dim' : ''}
                    onClick={() => setCategory(category === s.category ? null : s.category)}
                    onMouseEnter={e => donutTip.show(e, <><b>{s.pct}%</b> <span className="muted">{s.category} · {s.visits.toLocaleString()} visits</span></>)}
                    onMouseLeave={donutTip.hide}
                  />
                ))}
                <text x="80" y="78" textAnchor="middle" fontFamily="Outfit" fontSize="24" fill="#0C1220">{activeSlice ? activeSlice.pct + '%' : totalMix.toLocaleString()}</text>
                <text x="80" y="96" textAnchor="middle" fontFamily="DM Sans" fontSize="11" fill="#56677C">{activeSlice ? activeSlice.category : 'visits'}</text>
              </svg>
              <div style={{ flex: 1, minWidth: 150 }}>
                {slices.map(s => (
                  <div key={s.category} className={'legend-row' + (category === s.category ? ' sel' : '')} onClick={() => setCategory(category === s.category ? null : s.category)}>
                    <span className="dot" style={{ background: s.color, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }} />
                    <span style={{ flex: 1 }}>{s.category}</span>
                    <span className="mono muted">{s.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
            {donutTip.tip && <div className="tip" style={{ left: donutTip.tip.x, top: donutTip.tip.y }}>{donutTip.tip.content}</div>}
            {data.complaints.length === 0 && <p className="muted">No visits yet.</p>}
          </div>
        </Reveal>
      </div>

      <div className="row" style={{ marginBottom: 16, alignItems: 'stretch' }}>
        <Reveal style={{ flex: '2 1 560px', minWidth: 0 }}>
          <div className="card card-pad chart" ref={heatTip.ref} style={{ height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div className="display" style={{ fontSize: 18 }}>Peak hours</div>
                <div className="small muted" style={{ marginTop: 2 }}>Visits by weekday and hour · click a cell to pin it</div>
              </div>
              {busiest && <span className="pill neutral">Busiest: {DAYS[busiest.dow - 1]} {hourLabel(busiest.hour)}</span>}
            </div>
            <div className="table-wrap" style={{ borderRadius: 0 }}>
              <div className="heat" style={{ minWidth: 540 }}>
                {DAYS.map((day, di) => (
                  <div key={day} style={{ display: 'contents' }}>
                    <span className="muted" style={{ alignSelf: 'center' }}>{day}</span>
                    {HOURS.map((h, hi) => {
                      const v = peakMap[(di + 1) + '-' + h] || 0
                      const level = v === 0 ? 0 : Math.min(5, Math.ceil((v / maxPeak) * 5))
                      const key = di + '-' + h
                      return (
                        <div
                          key={h}
                          className={'heat-cell' + (cell?.key === key ? ' sel' : '')}
                          style={{ background: HEAT[level], animationDelay: (di * 40 + hi * 15) + 'ms' }}
                          onMouseEnter={e => heatTip.show(e, <><b>{v.toLocaleString()} visits</b><div className="muted">{day} · {hourLabel(h)}</div></>)}
                          onMouseLeave={heatTip.hide}
                          onClick={() => setCell(cell?.key === key ? null : { key, day, h, v })}
                        />
                      )
                    })}
                  </div>
                ))}
                <span />
                {HOURS.map(h => <span key={h} className="muted" style={{ textAlign: 'center' }}>{h % 12 || 12}{h >= 12 ? 'p' : 'a'}</span>)}
              </div>
            </div>
            {heatTip.tip && <div className="tip" style={{ left: heatTip.tip.x, top: heatTip.tip.y }}>{heatTip.tip.content}</div>}
            {cell && (
              <div className="alert" style={{ background: 'var(--card-2)', marginTop: 16, marginBottom: 0 }}>
                <b>{cell.day}, {hourLabel(cell.h)}</b>: {cell.v.toLocaleString()} visits in the last {days} days, {Math.round((cell.v / maxPeak) * 100)}% of the busiest slot. {cell.v / maxPeak > 0.7 ? 'Consider extra staff at this time.' : 'Quieter period.'}
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={80}>
          <div className="card card-pad" style={{ height: '100%' }}>
            <div className="display" style={{ fontSize: 18 }}>Visit frequency</div>
            <div className="small muted" style={{ marginTop: 2, marginBottom: 10 }}>How often each patient came in</div>
            {data.frequency.map(fr => (
              <div key={fr.visits} className="legend-row static" title={`${fr.patients.toLocaleString()} patients visited ${fr.visits} time(s)`}>
                <span style={{ width: 64 }}>{fr.visits} visit{fr.visits === '1' ? '' : 's'}</span>
                <div className="meter"><div style={{ width: (fr.patients / maxFreq) * 100 + '%' }} /></div>
                <span className="mono muted" style={{ width: 56, textAlign: 'right' }}>{fr.patients.toLocaleString()}</span>
              </div>
            ))}
            <div className="display" style={{ fontSize: 18, marginTop: 22 }}>Follow-ups</div>
            <div className="small muted" style={{ marginBottom: 10 }}>Last {days} days</div>
            <div className="legend-row static"><span style={{ flex: 1 }}>Created</span><b>{f.created.toLocaleString()}</b></div>
            <div className="legend-row static"><span style={{ flex: 1 }}>Completed</span><b>{f.completed.toLocaleString()}</b></div>
            <div className="legend-row static"><span style={{ flex: 1 }}>Returned on time</span><b>{completion}%</b></div>
            <div className="legend-row static"><span style={{ flex: 1 }}>Upcoming</span><b>{f.upcoming.toLocaleString()}</b></div>
          </div>
        </Reveal>
      </div>

      <div className="row" style={{ marginBottom: 16, alignItems: 'stretch' }}>
        <Reveal>
          <div className="card card-pad lift" style={{ height: '100%' }}>
            <div className="display" style={{ fontSize: 18 }}>Appointments</div>
            <div className="small muted" style={{ marginBottom: 10 }}>Booked through the patient portal · last {days} days</div>
            <div className="legend-row static"><span style={{ flex: 1 }}>Booked</span><b>{data.appointments.booked.toLocaleString()}</b></div>
            <div className="legend-row static"><span style={{ flex: 1 }}>Online consultations</span><b>{data.appointments.online.toLocaleString()}</b></div>
            <div className="legend-row static"><span style={{ flex: 1 }}>Clinic visits</span><b>{(data.appointments.booked - data.appointments.online).toLocaleString()}</b></div>
          </div>
        </Reveal>
        <Reveal delay={80} style={{ flex: '2 1 560px', minWidth: 0 }}>
          <div className="card card-pad" style={{ height: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div className="display" style={{ fontSize: 18 }}>Patient feedback</div>
                <div className="small muted" style={{ marginTop: 2 }}>{data.feedback.count.toLocaleString()} rating{data.feedback.count === 1 ? '' : 's'} in the last {days} days</div>
              </div>
              <div className="display" style={{ fontSize: 30 }}>{data.feedback.average ?? '—'}<span className="muted" style={{ fontSize: 14 }}> / 5</span></div>
            </div>
            {data.feedback.recent.map((r, i) => (
              <div key={i} className="legend-row static" style={{ alignItems: 'flex-start' }}>
                <span className="stars-text">{'★'.repeat(r.rating)}<span style={{ opacity: .25 }}>{'★'.repeat(5 - r.rating)}</span></span>
                <span style={{ flex: 1 }}>{r.comment || <span className="muted">No comment</span>}<div className="muted small">{r.name} · {fmtDate(r.created_at)}</div></span>
              </div>
            ))}
            {data.feedback.recent.length === 0 && <p className="muted">No feedback yet.</p>}
          </div>
        </Reveal>
      </div>

      <Reveal>
        <div className="card">
          <div className="card-pad" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="display" style={{ fontSize: 18 }}>Overdue follow-ups</div>
              <div className="small muted" style={{ marginTop: 2 }}>Most recently missed first</div>
            </div>
            {user.role !== 'admin' && <Link to="/followups" className="btn btn-sm">View all</Link>}
          </div>
          <div className="table-wrap" style={{ borderRadius: '0 0 20px 20px' }}>
            <table>
              <thead><tr><th>Patient</th><th>Phone</th><th>Was due</th><th>Status</th></tr></thead>
              <tbody>
                {data.overdue.map(o => (
                  <tr key={o.id} className={user.role !== 'admin' ? 'click' : ''} onClick={() => user.role !== 'admin' && navigate('/patients/' + o.patient_id)}>
                    <td><b>{o.name}</b> <span className="mono muted">{o.patient_code}</span></td>
                    <td className="mono muted">{o.phone}</td>
                    <td className="muted">{fmtDate(o.due_date)}</td>
                    <td><span className="pill red">{o.days_overdue} day{o.days_overdue === 1 ? "" : "s"} overdue</span></td>
                  </tr>
                ))}
                {data.overdue.length === 0 && <tr><td colSpan="4" className="muted">No overdue follow-ups.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </Reveal>
      <p className="muted small" style={{ marginTop: 18 }}>Follow-up flags and analytics are administrative aids, not medical advice. Analytics use pseudonymous patient keys.</p>
    </>
  )
}
