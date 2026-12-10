import { useEffect, useRef, useState } from 'react'
import './camera-capture.css'

type Props = {
  photo: File
  onClose: () => void
  onRetake: () => void
  onAccept: (photo: File) => void
}

export function NativePhotoReview({ photo, onClose, onRetake, onAccept }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const preview = useRef<HTMLImageElement>(null)
  const [url, setUrl] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  useEffect(() => {
    const next = URL.createObjectURL(photo)
    setReady(false)
    setError('')
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [photo])

  const accept = async () => {
    const image = preview.current
    if (!image || !ready || busy) return
    if (/\.(jpe?g|png|webp|bmp)$/i.test(photo.name) && photo.size <= 10 * 1024 * 1024) {
      onAccept(photo)
      return
    }
    setBusy(true)
    try {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 3200 / Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error()
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
      if (!jpeg || jpeg.size > 10 * 1024 * 1024) throw new Error()
      if (dialog.current?.open) onAccept(new File([jpeg], `questao-${Date.now()}.jpg`, { type: 'image/jpeg' }))
    } catch {
      setError('Não foi possível preparar a foto. Tire outra em formato JPEG.')
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} className="camera-modal" aria-labelledby="photo-title" onCancel={onClose}>
    <header><div><h2 id="photo-title">Confira a foto</h2><p>Verifique se o enunciado e as alternativas estão legíveis.</p></div>
      <button type="button" className="camera-close" aria-label="Fechar prévia" onClick={onClose}>×</button>
    </header>
    <div className="camera-photo-preview">
      {url && <img ref={preview} src={url} alt="Foto da questão" onLoad={() => setReady(true)} onError={() => setError('O navegador não conseguiu abrir esta foto. Tire outra em formato JPEG.')} />}
      {ready && <span key={url} className="camera-scan-line" aria-hidden="true" />}
    </div>
    {error && <p role="alert" className="camera-error">{error}</p>}
    <footer><button type="button" className="primary-button" disabled={busy} onClick={onRetake}>Tirar outra foto</button>
      <button type="button" className="primary-button" disabled={!ready || busy} onClick={accept}>{busy ? 'Preparando…' : 'Usar foto'}</button></footer>
  </dialog>
}
