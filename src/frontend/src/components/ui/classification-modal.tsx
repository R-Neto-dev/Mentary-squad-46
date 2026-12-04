import { useEffect, useRef, useState, type ReactNode } from 'react'

export function ClassificationModal({ id, title, errors, onClose, onConfirm, children }: { id: string; title: string; errors: string[]; onClose: () => void; onConfirm: () => void; children: ReactNode }) {
  const [submitted, setSubmitted] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    element?.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      element?.close()
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [])
  return <dialog ref={dialog} id={id} className="classification-modal" aria-labelledby={id + '-title'}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => {
      if (event.target === event.currentTarget) {
        const bounds = event.currentTarget.getBoundingClientRect()
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
      }
    }}>
    <header className="classification-modal-heading"><h2 id={id + '-title'}>{title}</h2><button type="button" aria-label="Fechar" onClick={onClose}>&times;</button></header>
    <form onSubmit={event => { event.preventDefault(); setSubmitted(true); if (!errors.length) onConfirm() }}>
      {children}
      {submitted && errors.length > 0 && <div className="classification-errors" role="alert">{errors.map(error => <p key={error}>{error}</p>)}</div>}
      <footer><button type="submit">Concluir</button></footer>
    </form>
  </dialog>
}
