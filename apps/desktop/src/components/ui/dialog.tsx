import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'

type Props = { open: boolean; onOpenChange: (v: boolean) => void; title: string; children: React.ReactNode }

export function Dialog({ open, onOpenChange, title, children }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}
          onClick={(e) => e.target === e.currentTarget && onOpenChange(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: [0.32, 0.72, 0, 1] }}
            className="w-full max-w-md border p-7"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.1)', borderRadius: 16, boxShadow: '0 24px 64px rgba(0,0,0,0.4)' }}
          >
            <h2 className="text-base font-semibold mb-5" style={{ color: 'rgb(var(--fl-t1))' }}>{title}</h2>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
