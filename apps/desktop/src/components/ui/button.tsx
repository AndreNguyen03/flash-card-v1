import * as React from 'react'

type Variant = 'default' | 'ghost' | 'outline' | 'destructive'
type Size = 'sm' | 'default' | 'lg' | 'icon'

const base =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--fl-accent)/0.55)] focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-40'

const variantCls: Record<Variant, string> = {
  default: 'text-white shadow-sm',
  ghost: 'hover:bg-[rgb(var(--fl-elev))] hover:text-[rgb(var(--fl-t1))] text-[rgb(var(--fl-t2))]',
  outline: 'border bg-transparent hover:bg-[rgb(var(--fl-elev))]',
  destructive: '',
}
const sizeCls: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg',
  default: 'h-9 px-4 py-2',
  lg: 'h-10 px-6',
  icon: 'h-9 w-9',
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className = '', variant = 'default', size = 'default', style, ...props }, ref) => {
    const variantStyle: React.CSSProperties =
      variant === 'default'
        ? { background: 'rgb(var(--fl-accent))', color: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.12)' }
        : variant === 'destructive'
          ? { background: 'rgba(239,68,68,0.12)', color: '#F87171' }
          : variant === 'outline'
            ? { borderColor: 'rgb(var(--fl-border) / 0.12)', color: 'rgb(var(--fl-t1))' }
            : {}
    return (
      <button
        ref={ref}
        className={`${base} ${variantCls[variant]} ${sizeCls[size]} ${className}`}
        style={{ ...variantStyle, ...style }}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'
