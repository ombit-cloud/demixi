import type { ReactNode } from 'react'

export function DemixiMark({ size, light = false }: { size: number; light?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ flex: 'none' }}>
      <circle cx="16" cy="16" r="16" fill={light ? '#FFFFFF' : '#3D3A9E'} />
      <rect x="9" y="12" width="3" height="8" rx="1.5" fill="#F2A93B" />
      <rect x="14.5" y="8" width="3" height="16" rx="1.5" fill={light ? '#3D3A9E' : '#FFFFFF'} />
      <rect x="20" y="11" width="3" height="10" rx="1.5" fill="#F2A93B" />
    </svg>
  )
}

export function TopBar({ back, label, dark = false }: { back: string; label: string; dark?: boolean }) {
  return (
    <div className="topbar">
      <a href={back} className={'round-btn' + (dark ? ' dark' : '')} aria-label="Back">
        <BackIcon />
      </a>
      <span className={'topbar-label' + (dark ? ' dark' : '')}>{label}</span>
    </div>
  )
}

export function Spinner({ children }: { children: ReactNode }) {
  return (
    <div className="center-msg" role="status">
      <div className="spinner" aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export const MicIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
)
export const PlayIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 4v16l13-8z" fill="currentColor" />
  </svg>
)
export const PauseIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
    <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
  </svg>
)
export const CheckIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...stroke} strokeWidth={2.4} style={{ flex: 'none' }}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)
export const PlusIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
export const BackIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
)
export const HomeIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
    <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
  </svg>
)
export const DocIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
    <path d="M7 3h7l5 5v13H7z" />
    <path d="M14 3v5h5M10 13h6M10 17h6" />
  </svg>
)
export const BookmarkIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
    <path d="M6 3h12v18l-6-4-6 4z" />
  </svg>
)

export const StopIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
  </svg>
)

/** A play button that knows when its own sound is loading or playing, and stops it on a second tap. */
export function SoundButton({
  active,
  loading,
  onClick,
  label,
  className = 'btn-pill btn-soft',
  showIcon = true,
}: {
  active: boolean
  loading: boolean
  onClick: () => void
  label: string
  className?: string
  showIcon?: boolean
}) {
  return (
    <button className={className + (active ? ' is-playing' : '')} onClick={onClick} aria-pressed={active}>
      {loading ? <span className="mini-spinner" aria-hidden="true" /> : active ? <StopIcon /> : showIcon ? <PlayIcon size={14} /> : null}
      {loading ? 'Loading…' : active ? 'Stop' : label}
    </button>
  )
}

export const GearIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" {...stroke}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
)
