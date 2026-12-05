import { forwardRef, type ComponentProps, type Ref } from 'react'
import type { LucideIcon } from 'lucide-react'
import { LiquidGlass } from './LiquidGlass'
import { cls } from '../lib/files'
import { snap } from '../lib/motion'


export const Pill = forwardRef(function Pill(
  { className, ...rest }: ComponentProps<typeof LiquidGlass>,
  ref: Ref<HTMLDivElement>,
) {
  return (
    <LiquidGlass
      ref={ref}
      layout
      transition={snap}
      whileHover={{ scale: 1.012 }}
      whileTap={{ scaleX: 1.02, scaleY: 0.98 }}
      className={cls('pill', className)}
      {...rest}
    />
  )
})

export function IconButton({
  label,
  icon: Icon,
  onClick,
  active,
  disabled,
  danger,
  size = 18,
}: {
  label: string
  icon: LucideIcon
  onClick?: () => void
  active?: boolean
  disabled?: boolean
  danger?: boolean
  size?: number
}) {
  return (
    <button
      type="button"
      className={cls('ib', active && 'on', danger && 'danger')}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={size} strokeWidth={1.6} />
    </button>
  )
}
