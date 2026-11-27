import './cartoon-button.css'

interface CartoonButtonProps {
  label: string
  color?: string
  hasHighlight?: boolean
  disabled?: boolean
  onClick?: () => void
}

export function CartoonButton({
  label,
  color = 'bg-orange-400',
  hasHighlight = true,
  disabled = false,
  onClick,
}: CartoonButtonProps) {
  return (
    <button
      type="button"
      className={`cartoon-button ${color}`}
      data-highlight={hasHighlight}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  )
}
