import { useEffect, useRef, useState } from 'react'
import './camera-capture.css'

export function CameraCapture({ onCapture, onClose }: { onCapture: (file: File) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [ready, setReady] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [error, setError] = useState('')
  const [orientation, setOrientation] = useState<'vertical' | 'horizontal'>('horizontal')

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | undefined
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    const element = dialog.current
    element?.showModal()
    document.body.style.overflow = 'hidden'

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setError('Para abrir a câmera, acesse o site por HTTPS ou localhost em um navegador compatível.')
          return
        }
        const camera = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })
        if (cancelled) {
          camera.getTracks().forEach(track => track.stop())
          return
        }
        stream = camera
        if (video.current) {
          video.current.srcObject = camera
          await video.current.play()
        }
      } catch (cause) {
        if (cancelled) return
        const name = cause instanceof DOMException ? cause.name : ''
        setError(name === 'NotAllowedError'
          ? 'Permita o acesso à câmera nas configurações do navegador e tente novamente.'
          : name === 'NotFoundError'
            ? 'Nenhuma câmera foi encontrada. Conecte uma webcam ou use a câmera do celular.'
            : 'Não foi possível abrir a câmera. Verifique se ela está disponível e tente novamente.')
      }
    }
    void startCamera()
    return () => {
      cancelled = true
      stream?.getTracks().forEach(track => track.stop())
      element?.close()
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [])

  const capture = () => {
    const source = video.current
    if (!source || !ready || capturing) return
    setCapturing(true)
    const canvas = document.createElement('canvas')
    const ratio = orientation === 'vertical' ? 3 / 4 : 4 / 3
    const cropWidth = Math.min(source.videoWidth, source.videoHeight * ratio)
    const cropHeight = cropWidth / ratio
    const scale = Math.min(1, 2560 / Math.max(cropWidth, cropHeight))
    canvas.width = Math.round(cropWidth * scale)
    canvas.height = Math.round(cropHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      setError('Não foi possível capturar a foto. Feche a câmera e tente novamente.')
      setCapturing(false)
      return
    }
    context.drawImage(source, (source.videoWidth - cropWidth) / 2, (source.videoHeight - cropHeight) / 2, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => {
      if (!dialog.current?.open) return
      if (!blob) {
        setError('Não foi possível capturar a foto. Tente novamente.')
        setCapturing(false)
        return
      }
      onCapture(new File([blob], `questao-${Date.now()}.jpg`, { type: 'image/jpeg' }))
      onClose()
    }, 'image/jpeg', 0.92)
  }

  return <dialog ref={dialog} className="camera-modal" aria-labelledby="camera-title" onCancel={event => { event.preventDefault(); onClose() }}>
    <header><div><h2 id="camera-title">Escaneie uma questão</h2><p>Enquadre o enunciado e as alternativas com boa iluminação.</p></div><button type="button" className="camera-close" aria-label="Fechar câmera" onClick={onClose}>×</button></header>
    <div className={`camera-viewfinder is-${orientation}`}>
      <video ref={video} autoPlay muted playsInline onLoadedData={() => setReady(true)} />
      {!ready && !error && <p className="camera-loading" role="status">Aguardando acesso à câmera…</p>}
      {ready && <div className="camera-frame" aria-hidden="true"><span className="camera-scan-line" /></div>}
    </div>
    {error && <p className="camera-error" role="alert">{error}</p>}
    <footer>
      <div className="camera-orientation" role="group" aria-label="Orientação da foto">
        <button type="button" className="orientation-option" aria-pressed={orientation === 'vertical'} disabled={capturing} onClick={() => setOrientation('vertical')}><svg width="16" height="20" viewBox="0 0 16 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="2" width="10" height="16" rx="2" /></svg>Vertical</button>
        <button type="button" className="orientation-option" aria-pressed={orientation === 'horizontal'} disabled={capturing} onClick={() => setOrientation('horizontal')}><svg width="20" height="16" viewBox="0 0 20 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="2" y="3" width="16" height="10" rx="2" /></svg>Horizontal</button>
      </div>
      <div className="camera-actions"><button type="button" className="primary-button camera-cancel" onClick={onClose}>Cancelar</button><button type="button" className="primary-button camera-shutter" disabled={!ready || capturing || !!error} onClick={capture}>{capturing ? 'Capturando…' : 'Capturar foto'}</button></div>
    </footer>
  </dialog>
}
