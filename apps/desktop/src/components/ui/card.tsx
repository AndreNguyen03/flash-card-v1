import * as React from 'react'

export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className = '', style, ...props }, ref) => (
    <div
      ref={ref}
      className={`border shadow-sm transition-all duration-100 ${className}`}
      style={{
        background: 'rgb(var(--fl-surface))',
        borderColor: 'rgb(var(--fl-border) / 0.08)',
        borderRadius: 16,
        boxShadow: '0 1px 3px rgba(0,0,0,0.12), 0 0 0 1px rgba(255,255,255,0.04)',
        ...style,
      }}
      {...props}
    />
  )
)
Card.displayName = 'Card'

export const CardHeader = ({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={`flex flex-col space-y-1.5 p-6 ${className}`} {...props} />
)
export const CardTitle = ({ className = '', ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
  <h3 className={`text-lg font-semibold tracking-tight ${className}`} style={{ color: 'rgb(var(--fl-t1))' }} {...props} />
)
export const CardDescription = ({ className = '', ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
  <p className={`text-sm ${className}`} style={{ color: 'rgb(var(--fl-t2))' }} {...props} />
)
export const CardContent = ({ className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={`p-6 pt-0 ${className}`} {...props} />
)
