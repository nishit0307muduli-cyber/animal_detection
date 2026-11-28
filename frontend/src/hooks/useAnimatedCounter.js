import { useState, useEffect, useRef } from 'react'

/**
 * Custom hook to smoothly animate a number counter from start to target value.
 * Uses ease-out cubic curve over the given duration (in ms).
 */
export function useAnimatedCounter(targetValue, duration = 750) {
  const [currentValue, setCurrentValue] = useState(targetValue)
  const animFrameRef = useRef(null)
  const prevTargetRef = useRef(targetValue)

  useEffect(() => {
    const startVal = Number(prevTargetRef.current) || 0
    const endVal = Number(targetValue) || 0
    prevTargetRef.current = endVal

    if (startVal === endVal) {
      setCurrentValue(endVal)
      return
    }

    const startTime = performance.now()

    const animate = (now) => {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      // Ease out cubic: 1 - (1 - t)^3
      const ease = 1 - Math.pow(1 - progress, 3)
      const nextVal = Math.round(startVal + (endVal - startVal) * ease)
      setCurrentValue(nextVal)

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(animate)
      } else {
        setCurrentValue(endVal)
      }
    }

    animFrameRef.current = requestAnimationFrame(animate)

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current)
      }
    }
  }, [targetValue, duration])

  return currentValue
}
