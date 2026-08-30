import { motion } from 'framer-motion'

export function Progress({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full ${className}`} style={{ background: 'rgb(var(--fl-border) / 0.12)' }}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: 'rgb(var(--fl-accent))' }}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
      />
    </div>
  )
}
