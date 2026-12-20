import { useEffect, useRef, useState } from 'react'

export function useCountUp(target, duration = 900) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    const end = Number(target) || 0
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(end)
      return
    }
    let frame
    const start = performance.now()
    const tick = now => {
      const t = Math.min(1, (now - start) / duration)
      setValue(Math.round(end * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])
  return value
}

export function CountUp({ value, suffix = '' }) {
  const n = useCountUp(value)
  return <>{n.toLocaleString()}{suffix}</>
}

export function Reveal({ children, delay = 0, className = '', style }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShown(true)
        observer.disconnect()
      }
    }, { threshold: 0.12 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className={'reveal ' + (shown ? 'in ' : '') + className} style={{ transitionDelay: delay + 'ms', ...style }}>
      {children}
    </div>
  )
}
