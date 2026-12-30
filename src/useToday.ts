import { useEffect, useState } from 'react'
import { isoDay } from './format.ts'

/** Heutiger Tag, der auch stimmt, wenn die App über Nacht offen war. */
export function useToday() {
  const [today, setToday] = useState(isoDay)
  useEffect(() => {
    const update = () => setToday(isoDay())
    document.addEventListener('visibilitychange', update)
    const timer = setInterval(update, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', update)
      clearInterval(timer)
    }
  }, [])
  return today
}
