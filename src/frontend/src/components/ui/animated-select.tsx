import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import './animated-select.css'

interface AnimatedSelectProps {
  id: string
  value: string
  options: { value: string; label: string }[]
  disabled?: boolean
  onChange: (value: string) => void
}

export function AnimatedSelect({ id, value, options, disabled, onChange }: AnimatedSelectProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const reduceMotion = useReducedMotion()
  const selected = options.findIndex(option => option.value === value)
  useEffect(() => {
    if (!open || !root.current?.closest('dialog')) return
    const frame = requestAnimationFrame(() => {
      document.getElementById(listId)?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [open, listId])
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  useEffect(() => {
    if (open) document.getElementById(listId + '-' + active)?.scrollIntoView({ block: 'nearest' })
  }, [active, open, listId])
  const choose = (next: string) => {
    onChange(next)
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div className="animated-select" ref={root} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <button id={id} ref={trigger} type="button" className="select-trigger" role="combobox"
        disabled={disabled} aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-haspopup="listbox" aria-activedescendant={open ? listId + '-' + active : undefined}
        onClick={() => { setActive(Math.max(0, selected)); setOpen(!open) }}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); return }
          if (event.key === 'Tab') { setOpen(false); return }
          if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault()
            setOpen(true)
            setActive(current => event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : !open ? Math.max(0, selected) : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
          } else if (open && ['Enter', ' '].includes(event.key)) {
            event.preventDefault()
            const option = options[active]
            if (option) choose(option.value)
          } else if (event.key.length === 1 && event.key !== ' ') {
            const match = options.findIndex(option => option.label.toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase()))
            if (match >= 0) { event.preventDefault(); setOpen(true); setActive(match) }
          }
        }}>
        <span>{options[selected]?.label ?? 'Selecione'}</span>
        <motion.svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          animate={{ rotate: open ? 180 : 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }} aria-hidden="true"><path d="m6 9 6 6 6-6" /></motion.svg>
      </button>
      <AnimatePresence>
        {open && !disabled && <motion.div className="select-options" id={listId} role="listbox" aria-labelledby={id}
          initial={{ opacity: 0, y: reduceMotion ? 0 : -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduceMotion ? 0 : -4 }}
          transition={{ duration: reduceMotion ? 0 : 0.16 }}>
          {options.map((option, index) => <div key={option.value} id={listId + '-' + index}
            className={`select-option${index === active ? ' is-active' : ''}`} role="option" aria-selected={option.value === value}
            onPointerDown={event => event.preventDefault()} onPointerMove={() => setActive(index)} onClick={event => { event.preventDefault(); choose(option.value) }}>
            <span>{option.label}</span><span aria-hidden="true">{option.value === value ? '✓' : ''}</span>
          </div>)}
        </motion.div>}
      </AnimatePresence>
    </div>
  )
}
