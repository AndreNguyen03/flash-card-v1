import { useCallback, useRef, useState } from 'react'

export function useFileDrop(onDrop: (file: File) => void) {
  const [isDragging, setIsDragging] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const counter = useRef(0)

  const onDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    counter.current++
    setIsDragging(true)
  }, [])

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    counter.current--
    if (counter.current === 0) setIsDragging(false)
  }, [])

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
  }, [])

  const onDropEvent = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      counter.current = 0
      setIsDragging(false)
      const file = e.dataTransfer.files[0]
      if (file) onDrop(file)
    },
    [onDrop],
  )

  return { ref, isDragging, onDragEnter, onDragLeave, onDragOver, onDropEvent }
}
