import { useId, useState, type KeyboardEvent } from 'react'

function normalize(text: string) {
  return text.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

type Props = {
  label: string
  accessibleLabel: string
  placeholder: string
  value: string
  options: readonly string[]
  isCode: boolean
  onChange: (value: string) => void
}

export function ClassificationAutocomplete({ label, accessibleLabel, placeholder, value, options, isCode, onChange }: Props) {
  const id = useId()
  const listId = `${id}-options`
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const query = normalize(value)
  const matches = open && (!isCode || query)
    ? options.filter(option => isCode ? option.toLowerCase().startsWith(query) : normalize(option).includes(query)).slice(0, isCode ? 12 : 50)
    : []
  const expanded = matches.length > 0

  function close() {
    setOpen(false)
    setActiveIndex(-1)
  }

  function select(option: string) {
    onChange(option)
    close()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && expanded) {
      event.preventDefault()
      close()
    }
    if (event.key === 'Enter' && expanded && matches[activeIndex] !== undefined) {
      event.preventDefault()
      select(matches[activeIndex])
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!expanded) {
        setOpen(true)
        return
      }
      event.preventDefault()
      const next = event.key === 'ArrowDown'
        ? (activeIndex + 1) % matches.length
        : (activeIndex > 0 ? activeIndex - 1 : matches.length - 1)
      setActiveIndex(next)
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: 'nearest' })
    }
  }

  return (
    <div className="classification-field classification-autocomplete">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-label={accessibleLabel}
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        required
        minLength={2}
        maxLength={isCode ? 10 : undefined}
        pattern=".*\S.*\S.*"
        title="Preencha pelo menos 2 caracteres, além de espaços."
        placeholder={placeholder}
        value={value}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={event => {
          onChange(event.target.value)
          setActiveIndex(-1)
          setOpen(true)
        }}
        onKeyDown={handleKeyDown}
      />
      {expanded && (
        <ul id={listId} role="listbox" aria-label={label} className="classification-suggestions">
          {matches.map((option, index) => (
            <li
              key={option}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={event => event.preventDefault()}
              onClick={() => select(option)}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
