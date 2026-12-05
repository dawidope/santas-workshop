import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from '../art/icons.tsx'

export type ButtonInk = 'pink' | 'blue' | 'yellow' | 'green' | 'red' | 'white' | 'plain'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  ink?: ButtonInk
  size?: 'lg' | 'md'
  wide?: boolean
  icon?: IconName
  children: ReactNode
}

/** A flat plate of ink with a second plate printed slightly off. Never smaller than a 64 px touch target. */
export default function Button({ ink = 'pink', size = 'lg', wide, icon, className, children, type = 'button', ...rest }: Props) {
  const cls = ['sw-btn', ink, size === 'md' ? 'md' : '', wide ? 'wide' : '', className ?? ''].filter(Boolean).join(' ')
  return (
    <button type={type} className={cls} {...rest}>
      {icon && <Icon name={icon} size={size === 'md' ? 24 : 28} />}
      {children}
    </button>
  )
}
