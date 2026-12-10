import { QuestionLibrary, readLibrary, type LibraryBatch, type LibraryData } from './components/ui/question-library'
import { QuestionPreview, QuestionInfo, getQuestionImages } from './components/ui/question-preview'
import { ClassificationModal } from './components/ui/classification-modal'
import { ClassificationAutocomplete } from './components/ui/classification-autocomplete'
import { bnccCodes } from './features/mentary/question-classification/bncc-codes'
import { CameraCapture } from './components/ui/camera-capture'
import { NativePhotoReview } from './components/ui/native-photo-review'
import { useEffect, useRef, useState } from 'react'
import { animate, motion, useInView, useReducedMotion } from 'motion/react'
import './App.css'
import { AnimatedSelect } from './components/ui/animated-select'
import './components/ui/cartoon-button.css'
import ProfileMenu from './components/ui/profile-menu'

type ApiStatus = 'checking' | 'online' | 'offline'
type Screen = 'dashboard' | 'extraction' | 'library' | 'history'
type QuestionClassification = {
  area: string
  discipline: string
  questionType: string
  schoolYear: string
  theme: string
  bnccSkill: string
  descriptor: string
  difficulty: string
}
const classificationAreas = [
  'Linguagens e suas Tecnologias',
  'Matemática e suas Tecnologias',
  'Ciências da Natureza e suas Tecnologias',
  'Ciências Humanas e Sociais Aplicadas',
]
const classificationDisciplines = [
  'Língua Portuguesa', 'Arte', 'Educação Física', 'Língua Inglesa',
  'Matemática', 'Ciências', 'Geografia', 'História', 'Ensino Religioso',
  'Biologia', 'Física', 'Química', 'Filosofia', 'Sociologia',
]
const classificationLimits = {
  area: { label: 'Área', max: 50 },
  discipline: { label: 'Disciplina', max: 50 },
  schoolYear: { label: 'Ano/série', max: 30 },
  theme: { label: 'Tema', max: 120 },
  bnccSkill: { label: 'BNCC', max: 10 },
  descriptor: { label: 'Descritor', max: 50 },
}
const classificationErrors = (classification: QuestionClassification) =>
  Object.entries(classificationLimits).flatMap(([field, rule]) =>
    classification[field as keyof QuestionClassification].trim().length > rule.max
      ? [`Ajuste o campo ${rule.label}: use no máximo ${rule.max} caracteres.`]
      : [])
const isClassificationComplete = (classification: QuestionClassification) =>
  classificationErrors(classification).length === 0 &&
  Object.values(classification).every(value => value.replace(/\s/g, '').length >= 2 && !/^desconhecid[oa]$/i.test(value.trim())) &&
  ['Fácil', 'Média', 'Difícil'].includes(classification.difficulty) &&
  ['Múltipla escolha', 'Discursiva', 'Verdadeiro ou falso'].includes(classification.questionType)

const defaultClassification = (questionType: string): QuestionClassification => ({
  area: '',
  discipline: '',
  questionType,
  schoolYear: '',
  theme: '',
  bnccSkill: '',
  descriptor: '',
  difficulty: '',
})
function normalizeClassification(value: Partial<QuestionClassification> | undefined, questionType: string): QuestionClassification {
  const result = { ...defaultClassification(questionType), ...value }
  for (const field of Object.keys(result) as (keyof QuestionClassification)[]) {
    if (typeof result[field] !== 'string' || /^desconhecid[oa]$/i.test(result[field].trim())) result[field] = ''
  }
  if (!result.questionType) result.questionType = questionType
  return result
}
export type ExtractedQuestion = {
  id: string
  number: string
  statement: string
  alternatives: string[]
  answer: number | null
  image?: string | undefined
  images?: string[]
  page?: number
  warnings?: string[]
  type: 'MULTIPLA ESCOLHA' | 'DISCURSIVA' | 'VERDADEIRO OU FALSO'
  classification: QuestionClassification
  classificationConfirmed?: boolean
}

function normalizeLibraryBatch(batch: LibraryBatch): LibraryBatch {
  return {
    ...batch,
    questions: batch.questions.map(question => ({
      ...question,
      type: question.type !== 'DISCURSIVA' && question.classification.questionType === 'Verdadeiro ou falso'
        ? 'VERDADEIRO OU FALSO' : question.type,
    })),
  }
}

const apiUrl = import.meta.env['VITE_API_URL'] ?? '/api'

function validAlternatives(question: ExtractedQuestion): ExtractedQuestion {
  if (question.type === 'DISCURSIVA') return question
  const kept = question.alternatives.map((text, index) => ({ text: text.trim(), index })).filter(item => item.text.length >= 2)
  const answer = kept.findIndex(item => item.index === question.answer)
  return { ...question, alternatives: kept.map(item => item.text), answer: answer < 0 ? null : answer }
}



function AnimatedMetric({ value, decimals = 0, suffix = '', digits = 1 }: { value: number; decimals?: number; suffix?: string; digits?: number }) {
  const ref = useRef<HTMLElement>(null)
  const visible = useInView(ref, { once: true })
  const reduceMotion = useReducedMotion()
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!visible || reduceMotion) return
    const animation = animate(0, value, { duration: 1.2, ease: 'easeOut', onUpdate: setCount })
    return () => animation.stop()
  }, [visible, reduceMotion, value])
  const format = (number: number) => number.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals, minimumIntegerDigits: digits }) + suffix
  return <strong ref={ref} aria-label={format(value)}><span aria-hidden="true">{format(reduceMotion ? value : count)}</span></strong>
}

function App() {
  const reduceMotion = useReducedMotion()
  const reveal = (delay = 0) => reduceMotion ? {} : {
    initial: { opacity: 0, y: 20 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 'some' as const },
    transition: { duration: 0.48, delay, ease: [0.22, 1, 0.36, 1] as const },
  }

  const [lightTheme, setLightTheme] = useState(() => {
    try { return localStorage.getItem('mentary-theme') === 'light' } catch { return false }
  })
  useEffect(() => {
    document.documentElement.dataset['theme'] = lightTheme ? 'light' : 'blue'
    try { localStorage.setItem('mentary-theme', lightTheme ? 'light' : 'blue') } catch { /* O tema funciona mesmo sem armazenamento. */ }
  }, [lightTheme])
  const requestRef = useRef<AbortController | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const nativeCameraInput = useRef<HTMLInputElement>(null)
  const [nativePhoto, setNativePhoto] = useState<File | null>(null)
  const openCamera = () => {
    const handheld = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    if (handheld && nativeCameraInput.current && 'capture' in nativeCameraInput.current) {
      nativeCameraInput.current.click()
    } else {
      setCameraOpen(true)
    }
  }
  const [fileSelectionVersion, setFileSelectionVersion] = useState(0)
  const [ocrInfo, setOcrInfo] = useState('')
  const [savedQuestions, setSavedQuestions] = useState<ExtractedQuestion[]>(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem('mentary-extractor-saved') ?? '[]')
      return Array.isArray(value) ? value.filter(q => q && typeof q.statement === 'string' && Array.isArray(q.alternatives) && q.alternatives.every((a: unknown) => typeof a === 'string') && typeof q.id === 'string' && (q.answer === null || (Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.alternatives.length))).map(q => ({
        ...q,
        type: q.alternatives.length ? q.type : 'DISCURSIVA' as const,
        classification: normalizeClassification(q.classification, q.alternatives.length ? 'Múltipla escolha' : 'Discursiva'),
      })) : []
    } catch { return [] }
  })
  const [library, setLibrary] = useState<LibraryData>(() => readLibrary(savedQuestions))
  const [cameraOpen, setCameraOpen] = useState(false)
  const [savedNoticeDismissed, setSavedNoticeDismissed] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [savedNoticeVersion, setSavedNoticeVersion] = useState(0)
  const savedNoticeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!savedNoticeVersion) return
    savedNoticeRef.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    })
  }, [savedNoticeVersion])
  useEffect(() => {
    if (!savedQuestions.length) return
    const timer = window.setTimeout(() => {
      setSavedNoticeDismissed(true)
      setSaveMessage('')
    }, 40000)
    return () => window.clearTimeout(timer)
  }, [savedQuestions, savedNoticeVersion])
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking')
  const [screen, setScreen] = useState<Screen>('extraction')
  const [databaseLibrary, setDatabaseLibrary] = useState<LibraryData>({ batches: [] })
  const [databaseLibraryLoaded, setDatabaseLibraryLoaded] = useState(false)
  const [databaseLibraryError, setDatabaseLibraryError] = useState('')
  const [databaseLibraryRefresh, setDatabaseLibraryRefresh] = useState(0)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileSource, setFileSource] = useState<'file' | 'camera'>('file')
  const uploadedFile = fileSource === 'file' ? selectedFile : null
  const hasUploadedPdf = uploadedFile !== null && /\.pdf$/i.test(uploadedFile.name)
  const [fileError, setFileError] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [extractionProgress, setExtractionProgress] = useState(0)
  const [extractionComplete, setExtractionComplete] = useState(false)
  const [resultVersion, setResultVersion] = useState(0)
  const resultsRef = useRef<HTMLElement>(null)
  const feedbackTimers = useRef(new Map<string, ReturnType<typeof setTimeout>[]>())
  const [questions, setQuestions] = useState<ExtractedQuestion[]>([])
  const [extractionMessage, setExtractionMessage] = useState('')
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>([])
  const [classificationSaveAttempts, setClassificationSaveAttempts] = useState<string[]>([])
  const [editingQuestions, setEditingQuestions] = useState<string[]>([])
  const [classificationQuestions, setClassificationQuestions] = useState<string[]>([])
  const [alternativeDrafts, setAlternativeDrafts] = useState<Record<string, string>>({})

  const [confirmingQuestions, setConfirmingQuestions] = useState<string[]>([])
  const [saveFeedback, setSaveFeedback] = useState(0)
  const [isSavingQuestions, setIsSavingQuestions] = useState(false)
  useEffect(() => {
    if (!saveFeedback) return
    const timer = window.setTimeout(() => setSaveFeedback(0), 2500)
    return () => window.clearTimeout(timer)
  }, [saveFeedback])
  const [editMessages, setEditMessages] = useState<Record<string, string>>({})

  const clearFeedbackTimers = (id?: string) => {
    if (id !== undefined) {
      feedbackTimers.current.get(id)?.forEach(clearTimeout)
      feedbackTimers.current.delete(id)
    } else {
      feedbackTimers.current.forEach(timers => timers.forEach(clearTimeout))
      feedbackTimers.current.clear()
    }
  }
  useEffect(() => () => {
    feedbackTimers.current.forEach(timers => timers.forEach(clearTimeout))
  }, [])
  useEffect(() => {
    if (!resultVersion) return
    resultsRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
  }, [resultVersion])


  const [deletedQuestion, setDeletedQuestion] = useState<{
    question: ExtractedQuestion; index: number; selected: boolean; saved: boolean
  } | null>(null)

  const deleteQuestion = (id: string) => {
    const index = questions.findIndex((question) => question.id === id)
    if (index < 0) return
    setDeletedQuestion({
      question: questions[index]!, index,
      selected: selectedQuestions.includes(id), saved: savedQuestions.some((question) => question.id === id)
    })
    setQuestions((current) => current.filter((question) => question.id !== id))
    setSelectedQuestions((current) => current.filter((questionId) => questionId !== id))
    setEditingQuestions((current) => current.filter((questionId) => questionId !== id))
    setExtractionMessage('')
  }

  const undoDelete = () => {
    if (!deletedQuestion) return
    const { question, index, selected } = deletedQuestion
    setQuestions((current) => [...current.slice(0, index), question, ...current.slice(index)])
    if (selected) setSelectedQuestions((current) => [...current, question.id])
    setDeletedQuestion(null)
  }

  const handleFile = (file?: File, source: 'file' | 'camera' = 'file') => {
    if (extracting || !file) return
    setSaveFeedback(0)
    setSaveMessage('')
    setOcrInfo('')
    setDeletedQuestion(null)
    setFileError('')
    setQuestions([])
    setSelectedQuestions([])
    setClassificationSaveAttempts([])
    setEditingQuestions([])
    setClassificationQuestions([])
    clearFeedbackTimers()
    setConfirmingQuestions([])
    setEditMessages({})
    setExtractionMessage('')
    setExtractionProgress(0)
    setExtractionComplete(false)
    if (!file) return

    if (!/\.(pdf|jpg|jpeg|png|webp|bmp|txt|csv|xls|xlsx|json|docx)$/i.test(file.name)) {
      setFileError('Formato não suportado. Escolha um dos tipos indicados.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setFileError('O arquivo ultrapassa o limite de 10 MB.')
      return
    }
    setOcrInfo('')
    setDeletedQuestion(null)
    setQuestions([])
    setSelectedQuestions([])
    setClassificationSaveAttempts([])
    setEditingQuestions([])
    setClassificationQuestions([])
    setAlternativeDrafts({})
    setExtractionMessage('')
    setSelectedFile(file)
    setFileSource(source)
    setFileSelectionVersion((version) => version + 1)
  }


  const extractQuestions = async () => {
    if (!selectedFile || extracting) return
    setDeletedQuestion(null)
    setExtracting(true)
    setExtractionProgress(0)
    setQuestions([])
    setExtractionMessage('')
    setEditingQuestions([])
    setConfirmingQuestions([])
    setEditMessages({})
    clearFeedbackTimers()
    setOcrInfo('')
    const controller = new AbortController()
    requestRef.current = controller
    // La API retorna o resultado completo; o progresso visual é estimado e nunca chega a 100 antes da resposta.
    const started = performance.now()
    const progressTimer = setInterval(() => {
      setExtractionProgress(Math.min(94, Math.round(94 * (1 - Math.exp(-(performance.now() - started) / 12000)))))
    }, 150)
    setFileError('')
    try {
      const formData = new FormData()
      formData.append('file', selectedFile)
      const response = await fetch(`${apiUrl}/extract`, { method: 'POST', body: formData, signal: controller.signal })
      const data = await response.json() as {
        message?: string
        questions?: Array<{ statement: string; options: string[]; answer?: number | null; image?: string; images?: string[]; warnings?: string[]; questionType?: string; classification?: QuestionClassification; source?: { row?: number; page?: number } }>
        data?: { ocr?: { engine?: string }; warnings?: string[]; format?: string; text?: string; questions?: Array<{ statement: string; options: string[]; answer?: number | null; image?: string; images?: string[]; warnings?: string[]; questionType?: string; classification?: QuestionClassification; source?: { row?: number; page?: number } }> }
      }
      if (!response.ok) throw new Error(data.message ?? 'Falha ao extrair o PDF.')
      const extractedQuestions = (data.data?.questions ?? data.questions ?? []).map((question, index): ExtractedQuestion => ({
        id: `question-${index + 1}`,
        number: String(question.source?.row ?? index + 1),
        statement: question.statement.replace(/_{3,}/g, '').trim(),
        alternatives: question.options,
        answer: typeof question.answer === 'number' && Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length ? question.answer : null,
        ...(typeof question.image === 'string' ? { image: question.image } : {}),
        ...(question.images?.length ? { images: question.images } : {}),
        ...(typeof question.source?.page === 'number' ? { page: question.source.page } : {}),
        ...(question.warnings ? { warnings: question.warnings } : {}),
        type: question.questionType === 'VERDADEIRO OU FALSO' ? 'VERDADEIRO OU FALSO' : question.options.length ? 'MULTIPLA ESCOLHA' : 'DISCURSIVA',
        classification: normalizeClassification(question.classification, question.options.length ? 'Múltipla escolha' : 'Discursiva'),
      }))
      clearInterval(progressTimer)
      setExtractionProgress(100)
      await new Promise(resolve => setTimeout(resolve, 450))
      controller.signal.throwIfAborted()
      setExtractionComplete(true)
      setQuestions(extractedQuestions)
      setSelectedQuestions(extractedQuestions.map((question) => question.id))
      const extractionWarnings = data.data?.warnings?.join(' ')
      setExtractionMessage(
        `${extractedQuestions.length ? `${extractedQuestions.length} questão(ões) extraída(s). Revise antes de salvar.` : 'Nenhuma questão numerada foi identificada. Confira se há enunciados e alternativas legíveis no arquivo.'}${extractionWarnings ? ` ${extractionWarnings}` : ''}`,
      )
      if (data.data?.ocr) setOcrInfo('Leitura por OCR (OCRia-nano-1). Revise principalmente números, símbolos e gabaritos.')
      else setOcrInfo('Leitura direta do texto. Gabaritos só são preenchidos quando identificados explicitamente no arquivo.')
      if (extractedQuestions.length) setResultVersion(version => version + 1)
    } catch (error) {
      setFileError(controller.signal.aborted ? 'Extração cancelada.' : error instanceof Error ? error.message : 'Falha ao extrair o arquivo.')
    } finally {
      clearInterval(progressTimer)
      requestRef.current = null
      setExtracting(false)
    }

  }

  const toggleQuestion = (id: string) => {
    setSelectedQuestions((current) => current.includes(id)
      ? current.filter((questionId) => questionId !== id)
      : [...current, id])
  }

  const updateQuestion = (id: string, changes: Partial<ExtractedQuestion>) => {
    setQuestions((current) => current.map((question) => (
      question.id === id ? { ...question, ...changes } : question
    )))
  }

  const changeQuestionType = (id: string, type: ExtractedQuestion['type']) => {
    const question = questions.find(item => item.id === id)
    if (!question || question.type === type) return
    const questionType = type === 'DISCURSIVA' ? 'Discursiva' : type === 'VERDADEIRO OU FALSO' ? 'Verdadeiro ou falso' : 'Múltipla escolha'
    updateQuestion(id, {
      type,
      alternatives: type === 'VERDADEIRO OU FALSO' ? ['Verdadeiro', 'Falso'] : question.alternatives,
      answer: null,
      warnings: [],
      classification: { ...question.classification, questionType },
      classificationConfirmed: false,
    })
  }

  const updateClassification = (
    id: string,
    field: keyof QuestionClassification,
    value: string,
  ) => {
    const question = questions.find((item) => item.id === id)
    if (!question) return
    updateQuestion(id, {
      classification: { ...question.classification, [field]: value },
      classificationConfirmed: false,
    })
  }

  const toggleClassification = (id: string) => {
    setClassificationQuestions((current) => current.includes(id)
      ? current.filter((questionId) => questionId !== id)
      : [...current, id])
  }

  const pendingImageUploads = useRef(new Set<string>())
  const updateQuestionImage = async (questionId: string, file?: File, replaceIndex?: number) => {
    if (!file) return
    if (pendingImageUploads.current.has(questionId)) {
      setFileError('Aguarde o envio da imagem anterior.')
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      setFileError('Selecione uma imagem JPG, PNG, WebP ou AVIF.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError('A imagem deve ter no máximo 5 MB.')
      return
    }
    const formData = new FormData()
    formData.append('file', file)
    pendingImageUploads.current.add(questionId)
    try {
      const question = questions.find(item => item.id === questionId)
      if (!question) return
      const digest = async (buffer: ArrayBuffer) => {
        const hash = await crypto.subtle.digest('SHA-256', buffer)
        return Array.from(new Uint8Array(hash)).join(',')
      }
      const incomingHash = await digest(await file.arrayBuffer())
      const existingHashes = await Promise.all(getQuestionImages(question).map(async (url, index) => {
        if (index === replaceIndex) return null
        const response = await fetch(url)
        if (!response.ok) throw new Error('Não foi possível conferir as imagens existentes. Tente novamente.')
        return digest(await response.arrayBuffer())
      }))
      if (existingHashes.includes(incomingHash)) {
        setFileError('Esta imagem já foi adicionada a esta questão. Escolha outra imagem.')
        return
      }
      const response = await fetch(`${apiUrl}/images`, { method: 'POST', body: formData })
      const data = await response.json() as { url?: string; message?: string }
      const imageUrl = data.url
      if (!response.ok || !imageUrl) {
        throw new Error(data.message ?? 'Não foi possível enviar a imagem.')
      }
      setQuestions((current) => current.map((question) => {
        if (question.id !== questionId) return question
        const images = getQuestionImages(question)
        const updatedImages = replaceIndex === undefined
          ? [...images, imageUrl]
          : images.map((image, index) => index === replaceIndex ? imageUrl : image)
        return {
          ...question,
          image: updatedImages[0],
          images: updatedImages.slice(1),
        }
      }))
      setFileError('')
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Não foi possível enviar a imagem.')
    } finally {
      pendingImageUploads.current.delete(questionId)
    }
  }

  const removeQuestionImage = (questionId: string, imageIndex: number) => {
    setQuestions((current) => current.map((question) => {
      if (question.id !== questionId) return question
      const images = getQuestionImages(question).filter((_, index) => index !== imageIndex)
      return {
        ...question,
        image: images[0],
        images: images.slice(1),
      }
    }))
  }

  const updateAlternative = (questionId: string, alternativeIndex: number, value: string) => {
    setQuestions((current) => current.map((question) => {
      if (question.id !== questionId) return question
      const alternatives = [...question.alternatives]
      alternatives[alternativeIndex] = value
      return { ...question, alternatives }
    }))
  }

  const addAlternative = (questionId: string) => {
    const alternative = alternativeDrafts[questionId]?.trim() ?? ''
    if (!alternative) {
      setFileError('Digite uma alternativa antes de adicioná-la.')
      return
    }
    setQuestions((current) => current.map((question) => (
      question.id === questionId
        ? { ...question, alternatives: [...question.alternatives, alternative] }
        : question
    )))
    setAlternativeDrafts((current) => ({ ...current, [questionId]: '' }))
    setFileError('')
  }

  const removeAlternative = (questionId: string, alternativeIndex: number) => {
    setQuestions((current) => current.map((question) => (
      question.id === questionId
        ? {
          ...question,
          alternatives: question.alternatives.filter((_, index) => index !== alternativeIndex),
          answer: question.answer === alternativeIndex ? null
            : question.answer !== null && question.answer > alternativeIndex ? question.answer - 1 : question.answer,
        }
        : question
    )))
  }

  const toggleEditing = (id: string) => {
    clearFeedbackTimers(id)
    setConfirmingQuestions(current => current.filter(questionId => questionId !== id))
    setEditMessages(current => ({ ...current, [id]: '' }))
    setEditingQuestions((current) => current.includes(id)
      ? current.filter((questionId) => questionId !== id)
      : [...current, id])
  }

  const confirmQuestion = (id: string) => {
    clearFeedbackTimers(id)
    const question = questions.find(item => item.id === id)
    if (!question) return
    const cleaned = validAlternatives(question)
    updateQuestion(id, cleaned)
    if (!cleaned.statement.trim() || (cleaned.type !== 'DISCURSIVA' && cleaned.alternatives.length < 2)) {
      setEditMessages(current => ({ ...current, [id]: !cleaned.statement.trim() ? 'Preencha o enunciado antes de confirmar.' : 'Adicione pelo menos duas alternativas com 2 ou mais caracteres. Campos vazios ou curtos foram removidos.' }))
      return
    }
    if (cleaned.type !== 'DISCURSIVA' && (cleaned.answer === null || !Number.isInteger(cleaned.answer) || cleaned.answer < 0 || cleaned.answer >= cleaned.alternatives.length)) {
      setEditMessages(current => ({ ...current, [id]: 'Selecione o gabarito antes de confirmar a questão.' }))
      return
    }
    const removed = question.alternatives.length - cleaned.alternatives.length
    setEditMessages(current => ({ ...current, [id]: removed ? `${removed} alternativa(s) com menos de 2 caracteres removida(s).` : '' }))
    setConfirmingQuestions(current => [...current.filter(questionId => questionId !== id), id])
    feedbackTimers.current.set(id, [
      setTimeout(() => {
        setEditingQuestions(current => current.filter(questionId => questionId !== id))
        setConfirmingQuestions(current => current.filter(questionId => questionId !== id))
      }, 250),
      setTimeout(() => {
        setEditMessages(current => ({ ...current, [id]: '' }))
        feedbackTimers.current.delete(id)
      }, 5000),
    ])
  }

  const selectedNumbering = new Map(questions
    .filter((question) => selectedQuestions.includes(question.id))
    .map((question, index) => [question.id, String(index + 1)]))
  const displayQuestions = questions.map((question) => ({
    ...question, number: selectedNumbering.get(question.id) ?? question.number,
  }))

  const selectedForReview = displayQuestions.filter(q => selectedQuestions.includes(q.id)).map(validAlternatives)
  const classificationReviewErrors = (q: ExtractedQuestion) => [
    ...classificationErrors(q.classification),
    ...(!['Fácil', 'Média', 'Difícil'].includes(q.classification.difficulty) ? ['Selecione a dificuldade.'] : []),
    ...(Object.values(q.classification).some(value => value.replace(/\s/g, '').length < 2) ? ['Preencha todos os campos da classificação com pelo menos 2 caracteres.'] : []),
    ...(isClassificationComplete(q.classification) && !q.classificationConfirmed ? ['Confirme a classificação desta questão.'] : []),
  ]
  const reviewErrors = (items: ExtractedQuestion[], includeClassification = true) => items.flatMap(q => [
    ...(includeClassification ? classificationReviewErrors(q).map(message => `Questão ${q.number}: ${message}`) : []),
    ...(!q.statement.trim() ? [`Questão ${q.number}: enunciado vazio.`] : []),
    ...(q.type !== 'DISCURSIVA' && (q.alternatives.length < 2 || q.alternatives.some(a => !a.trim())) ? [`Questão ${q.number}: preencha pelo menos duas alternativas.`] : []),
    ...(q.type !== 'DISCURSIVA' && (q.answer === null || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.alternatives.length) ? [`Questão ${q.number}: informe um gabarito válido antes de salvar ou exportar.`] : []),
  ])
  const questionsWithoutAnswer = selectedForReview.filter(q =>
    q.type !== 'DISCURSIVA' && (q.answer === null || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.alternatives.length))
  const saveSelectedQuestions = async () => {
    setSaveFeedback(0)
    setClassificationSaveAttempts(selectedForReview.map(question => question.id))
    if (!selectedForReview.length) { setFileError('Selecione pelo menos uma questão para salvar.'); return }
    const errors = reviewErrors(selectedForReview)
    if (errors.length) { setFileError(reviewErrors(selectedForReview, false).join(' ')); return }
    setIsSavingQuestions(true)
    try {
      const response = await fetch(`${apiUrl}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: selectedFile?.name ?? 'Questões revisadas', questions: selectedForReview.map(question => ({ ...question, type: question.type === 'VERDADEIRO OU FALSO' ? 'MULTIPLA ESCOLHA' : question.type })) }),
      })
      const result = await response.json() as { data?: LibraryBatch; message?: string }
      if (!response.ok) throw new Error(result.message || 'Não foi possível salvar as questões no banco de dados.')
      if (!result.data || typeof result.data.id !== 'string' || !Array.isArray(result.data.questions)) {
        throw new Error('A resposta do banco de dados está em um formato inválido.')
      }
      const batch = normalizeLibraryBatch(result.data)
      const nextLibrary = { batches: [batch, ...library.batches] }
      setDatabaseLibrary(current => ({
        batches: [batch, ...current.batches.filter(item => item.id !== batch.id)],
      }))
      setLibrary(nextLibrary)
      let saveNotice = `${selectedForReview.length} questão(ões) salva(s) no banco de questões.`
      try {
        localStorage.setItem('mentary-question-library', JSON.stringify(nextLibrary))
        localStorage.setItem('mentary-extractor-saved', JSON.stringify(selectedForReview))
      } catch {
        saveNotice += ' O histórico local não pôde ser atualizado neste dispositivo.'
      }
      setSavedQuestions(selectedForReview)
      setSavedNoticeDismissed(false)
      setSavedNoticeVersion(version => version + 1)
      setSaveFeedback(current => current + 1)
      setExtractionMessage('')
      setFileError('')
      setSaveMessage(saveNotice)
      setScreen('library')
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Não foi possível salvar as questões no banco de dados.')
    } finally {
      setIsSavingQuestions(false)
    }
  }
  const exportQuestions = (format: 'json' | 'csv') => {
    if (!selectedForReview.length) return
    const errors = reviewErrors(selectedForReview)
    if (errors.length) { setFileError(reviewErrors(selectedForReview, false).join(' ')); return }
    const cell = (value: unknown) => {
      let text = String(value ?? '')
      if (/^[\s]*[=+@-]/.test(text)) text = "'" + text
      return '"' + text.replaceAll('"', '""') + '"'
    }
    const rows = selectedForReview.map(q => ({ number: Number(q.number), statement: q.statement, type: q.type, options: q.type === 'DISCURSIVA' ? [] : q.alternatives, answer_index: q.type === 'DISCURSIVA' ? null : q.answer, gabarito: q.type === 'DISCURSIVA' || q.answer === null ? null : String.fromCharCode(65 + q.answer), image: q.image ?? null, images: q.images ?? [], classification: q.classification }))
    const content = format === 'json' ? JSON.stringify({ questions: rows }, null, 2)
      : '\ufeff' + [['number', 'statement', 'type', 'options', 'gabarito', 'images', 'area', 'discipline', 'school_year', 'theme', 'bncc_skill', 'descriptor', 'difficulty'], ...rows.map(q => [q.number, q.statement, q.type, q.options.join(' | '), q.gabarito, [q.image, ...q.images].filter(Boolean).join(' | '), q.classification.area, q.classification.discipline, q.classification.schoolYear, q.classification.theme, q.classification.bnccSkill, q.classification.descriptor, q.classification.difficulty])].map(row => row.map(cell).join(';')).join('\r\n')
    const url = URL.createObjectURL(new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `mentary-questoes.${format}`; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const restoreSaved = () => {
    setClassificationSaveAttempts([])
    setQuestions(savedQuestions); setSelectedQuestions(savedQuestions.map(q => q.id)); setEditingQuestions([]); setDeletedQuestion(null)
    setFileError(''); setExtractionMessage('Lote salvo carregado para revisão.'); setOcrInfo('')
  }
  useEffect(() => () => requestRef.current?.abort(), [])

  useEffect(() => {
    let active = true

    fetch(`${apiUrl}/health`)
      .then((response) => {
        if (!response.ok) throw new Error('API indisponível')
        if (active) setApiStatus('online')
      })
      .catch(() => {
        if (active) setApiStatus('offline')
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (screen !== 'library') return
    const controller = new AbortController()
    fetch(`${apiUrl}/questions`, { signal: controller.signal })
      .then(async response => {
        const result = await response.json() as { data?: LibraryData; message?: string }
        if (!response.ok) throw new Error(result.message || 'Não foi possível carregar o banco de questões.')
        if (!result.data || !Array.isArray(result.data.batches)) throw new Error('A resposta do banco de questões está em um formato inválido.')
        if (!controller.signal.aborted) {
          setDatabaseLibrary({ batches: result.data.batches.map(normalizeLibraryBatch) })
          setDatabaseLibraryError('')
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setDatabaseLibraryError(error instanceof Error ? error.message : 'Não foi possível carregar o banco de questões.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setDatabaseLibraryLoaded(true)
      })
    return () => controller.abort()
  }, [screen, databaseLibraryRefresh])

  return (
    <div className={`app-shell${lightTheme ? ' theme-light' : ''}`}>
      <header className="mentary-header">
        <motion.a {...reveal()} className="mentary-home" href="/" onClick={(event) => { event.preventDefault(); setScreen('dashboard') }} aria-label="Mentary - início">
          <img src="/marca_mentary_horizontal.webp" alt="Mentary" width="200" />
        </motion.a>
        <ProfileMenu lightTheme={lightTheme} onThemeChange={setLightTheme} />
      </header>
      <motion.aside {...reveal(0.1)} className="mascot-column" aria-label="Mascote da Mentary">
        <img className="mentary-mascot" src="/capivara.png" alt="Capivara da Mentary com óculos de realidade virtual" width="1280" height="1280" />
      </motion.aside>
      <main className="content">
        <nav className="workspace-nav" aria-label="Navegação principal">
          {([{ id: 'dashboard', label: 'Painel' }, { id: 'extraction', label: 'Extrair questões' }, { id: 'library', label: 'Banco de questões' }, { id: 'history', label: 'Histórico' }] as const).map(item => <button type="button" key={item.id} className={screen === item.id ? 'workspace-tab active' : 'workspace-tab'} aria-current={screen === item.id ? 'page' : undefined} onClick={() => setScreen(item.id)}>{item.label}</button>)}
        </nav>
        {screen === 'library' || screen === 'history' ? <QuestionLibrary
          key={screen}
          data={screen === 'history' ? library : databaseLibrary}
          history={screen === 'history'}
          onExtract={() => setScreen('extraction')}
          loading={screen === 'library' && !databaseLibraryLoaded}
          error={screen === 'library' ? databaseLibraryError : ''}
          notice={screen === 'library' ? saveMessage : ''}
          onRetry={() => {
            setDatabaseLibraryLoaded(false)
            setDatabaseLibraryError('')
            setDatabaseLibraryRefresh(version => version + 1)
          }}
        /> : screen === 'extraction' ? (
          <section className="extraction-screen">
            <motion.div {...reveal()} className="extraction-heading">
              <div>
                <p className="eyebrow">CAPACIDADE 1</p>
                <h1>Extrair questões</h1>
                <p className="subtitle">
                  Envie um material educacional e transforme-o em questões estruturadas para revisão.
                </p>
              </div>
              <span className="step-indicator">{extracting ? 'Lendo material.' : questions.length ? '2 de 3 · Revisar e exportar' : '1 de 3 · Enviar material'}</span>
            </motion.div>

            <motion.div {...reveal(0.08)}
              aria-disabled={extracting}
              className={`upload-area ${uploadedFile ? 'has-file' : ''}`}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                handleFile(event.dataTransfer.files[0])
              }}
            >
              {uploadedFile && <span key={fileSelectionVersion} className="upload-success-fill" aria-hidden="true" />}
              <span className={`upload-icon ${uploadedFile ? 'file-type-icon' : ''}`} aria-hidden="true">
                {uploadedFile ? (
                  <>
                    <svg width="36" height="40" viewBox="0 0 36 40" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M8 2h13l9 9v25a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" /><path d="M21 2v9h9" /></svg>
                    <span>{uploadedFile.name.split('.').pop()?.toUpperCase()}</span>
                  </>
                ) : '↑'}
              </span>
              <div className="upload-file-row">
                <label className="upload-file-label" htmlFor="material-upload"><strong>{uploadedFile ? uploadedFile.name : 'Arraste seu arquivo aqui'}</strong></label>
                {uploadedFile && <button className="replace-file-button" type="button" disabled={extracting} aria-label="Trocar arquivo" title="Trocar arquivo" onClick={() => fileInputRef.current?.click()}>
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7H4m0 0 4-4M4 7l4 4M4 17h16m0 0-4-4m4 4-4 4" /></svg>
                </button>}
              </div>
              {hasUploadedPdf ? (
                <div className="pdf-attachment-status" role="status">
                  <span className="pdf-attachment-check" aria-hidden="true" />
                  PDF anexado
                </div>
              ) : uploadedFile ? (
                <span role="status">Arquivo anexado. Pronto para extrair.</span>
              ) : (
                <button className="browse-file-button" type="button" onClick={() => fileInputRef.current?.click()}>ou clique aqui para procurar no computador</button>
              )}
              <small>PDF, imagens, DOCX, TXT, CSV, XLS/XLSX ou JSON • até 10 MB</small>
              <input
                id="material-upload"
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp,.txt,.csv,.xls,.xlsx,.json,.docx"
                disabled={extracting}
                onChange={(event) => { handleFile(event.target.files?.[0]); event.target.value = '' }}
              />
            </motion.div>
            <div className={`scan-material${fileSource === 'camera' ? ' has-capture' : ''}`}>
              {fileSource === 'camera' && <span key={fileSelectionVersion} className="upload-success-fill" aria-hidden="true" />}
              <div className="scan-icon" aria-hidden="true">
                {fileSource === 'camera' ? (
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>
                ) : (
                  <><svg width="42" height="40" viewBox="0 0 32 40" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 2H5a3 3 0 0 0-3 3v4M23 2h4a3 3 0 0 1 3 3v4M2 31v4a3 3 0 0 0 3 3h4M30 31v4a3 3 0 0 1-3 3h-4" /><path d="M9 8h11l4 4v20H8V9a1 1 0 0 1 1-1Z" /><path d="M20 8v5h4M12 18h8M12 23h8M12 28h5" /></svg><span className="scan-light" /></>
                )}
              </div>
              <div><h2>Escaneie uma questão</h2>{fileSource === 'camera' ? <p role="status">Foto capturada. Pronta para extrair.</p> : <p>Fotografe o enunciado e as alternativas com boa iluminação.</p>}</div>
              <input hidden type="file" accept="image/*" capture="environment" ref={nativeCameraInput}
                onChange={event => {
                  const photo = event.currentTarget.files?.[0]
                  if (photo) setNativePhoto(photo)
                  event.currentTarget.value = ''
                }} />
              <button className="primary-button scan-button" disabled={extracting} onClick={openCamera}>{fileSource === 'camera' ? 'Trocar foto' : 'Abrir câmera'}</button>
              <small>Use a câmera do celular ou a webcam. Capture a foto e clique em Iniciar extração.</small>
            </div>
            {cameraOpen && <CameraCapture onCapture={file => handleFile(file, 'camera')} onClose={() => setCameraOpen(false)} />}
            {nativePhoto && <NativePhotoReview photo={nativePhoto} onRetake={openCamera} onClose={() => setNativePhoto(null)} onAccept={photo => {
              handleFile(photo, 'camera')
              setNativePhoto(null)
            }} />}
            {fileError && <p className="file-error" role="alert">{fileError}</p>}
            {selectedFile && <button className={`primary-button extract-button ${extracting ? 'is-extracting' : ''} ${extractionComplete ? 'is-complete' : ''}`} type="button" onClick={extractQuestions} disabled={extracting || extractionComplete} aria-describedby={extracting ? 'extraction-status' : undefined}>
              {(extracting || extractionComplete) && <span className="extract-button-fill" style={{ width: `${extractionProgress}%` }} aria-hidden="true" />}
              <span className="extract-button-content">
                {(extracting || extractionComplete) && <span className={extractionProgress === 100 ? 'extraction-check' : 'extraction-spinner'} aria-hidden="true">{extractionProgress === 100 ? '✓' : ''}</span>}
                <span>{extractionComplete || (extracting && extractionProgress === 100) ? 'Concluído' : extracting ? 'Extraindo' : 'Iniciar extração'}</span>
                {(extracting || extractionComplete) && <span className="extraction-percentage">{extractionProgress}%</span>}
              </span>
            </button>}
            {extracting && <div className="extraction-progress"><span id="extraction-status" role="status">{extractionProgress === 100 ? 'Arquivo processado. Preparando as questões…' : 'Progresso estimado. O OCR pode levar alguns minutos.'}</span><button type="button" className="alternative-add" onClick={() => requestRef.current?.abort()}>Cancelar extração</button></div>}
            {ocrInfo && <p className="review-note">{ocrInfo}</p>}
            {savedQuestions.length > 0 && !savedNoticeDismissed && <div className="saved-lot" ref={savedNoticeRef}><span>{savedQuestions.length} questão(ões) guardada(s) neste navegador.</span><button type="button" className="alternative-add" disabled={extracting} onClick={restoreSaved}>Abrir lote salvo</button><button type="button" className="alternative-add" onClick={() => setScreen('library')}>Abrir banco de questões</button><button type="button" className="alternative-add" onClick={() => setScreen('history')}>Abrir histórico</button></div>}
            {saveMessage && <p className="extraction-message extraction-success" role="status">{saveMessage}</p>}
            {extractionMessage && <p className={`extraction-message${extractionComplete ? ' extraction-success' : ''}`}>{extractionMessage}</p>}

            {deletedQuestion && (
              <div className="delete-notice" role="status">
                <span>Questão {deletedQuestion.question.number} excluída.</span>
                <button type="button" onClick={undoDelete}>Desfazer</button>
              </div>
            )}
            {questions.length > 0 && (
              <section className="questions-result" ref={resultsRef}>
                <motion.div {...reveal()} className="questions-header">
                  <div>
                    <h2>Questões extraídas</h2>
                    <p>Selecione as questões que deseja salvar.</p>
                  </div>
                  <button className={`primary-button save-button${saveFeedback ? ' save-success' : ''}`} type="button" onClick={saveSelectedQuestions} disabled={!selectedQuestions.length || questionsWithoutAnswer.length > 0 || isSavingQuestions} aria-describedby={questionsWithoutAnswer.length ? "answer-required" : undefined}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z" /><path d="M7 3v6h10V3M7 21v-8h10v8" /></svg>
                    <span key={saveFeedback} aria-live="polite">{isSavingQuestions ? 'Salvando no banco...' : saveFeedback ? '✓ Seleção salva' : `Salvar selecionadas (${selectedQuestions.length})`}</span>
                  </button>
                </motion.div>

                {questionsWithoutAnswer.length > 0 && <p id="answer-required" className="question-warning" role="status">
                  Salvamento bloqueado: informe o gabarito da(s) questão(ões) {questionsWithoutAnswer.map(q => q.number).join(', ')}. Clique no lápis para editar ou desmarque as que não deseja salvar.
                </p>}
                <div className="review-tools">
                  <button type="button" className="alternative-add select-all-button" onClick={() => setSelectedQuestions(questions.map(q => q.id))}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 6 2 2 4-4m-6 12 2 2 4-4M13 6h8M13 16h8M13 21h8" /></svg>Selecionar todas</button>
                  <button type="button" className="alternative-add deselect-all-button" onClick={() => setSelectedQuestions([])}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18M3 10h10M3 15h10M3 20h18m-5-9 5 5m0-5-5 5" /></svg>Desmarcar todas</button>
                  <button type="button" className="alternative-add" disabled={!selectedQuestions.length} onClick={() => exportQuestions('json')}>Exportar JSON</button>
                  <button type="button" className="alternative-add" disabled={!selectedQuestions.length} onClick={() => exportQuestions('csv')}>Exportar CSV</button>
                  <span>{selectedForReview.filter(q => q.type !== 'DISCURSIVA' && q.answer === null).length} objetiva(s) selecionada(s) sem gabarito</span>
                </div>
                <p className="review-note">O salvamento guarda apenas o lote selecionado neste navegador. Gabaritos extraídos precisam de conferência humana.</p>
                {displayQuestions.map((question) => (
                  <motion.article {...reveal()} className={`question-card ${selectedQuestions.includes(question.id) ? 'selected' : ''}`} key={question.id}>
                    <div className="question-toolbar">
                      <label className="question-select">
                        <input type="checkbox" checked={selectedQuestions.includes(question.id)} onChange={() => toggleQuestion(question.id)} />
                        <span className="question-number">
                          <span className="question-selection-text" key={String(selectedNumbering.has(question.id))}>
                            {selectedNumbering.has(question.id) ? `${question.number}° Questão` : 'Não selecionada'}
                          </span>
                        </span>
                      </label>
                      {editingQuestions.includes(question.id) ? (
                        <div className="question-top-actions">
                        <button className="delete-question" type="button" onClick={() => deleteQuestion(question.id)} aria-label={`Excluir questão ${question.number}`}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" /></svg>
                        </button>
                      <button type="button" className="confirm-question-button" disabled={confirmingQuestions.includes(question.id)} onClick={() => confirmQuestion(question.id)}>
                        Confirmar
                        {confirmingQuestions.includes(question.id) && <svg className="confirmation-tick" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>}
                      </button>
                        </div>
                      ) : <button
                        className="edit-button question-edit-trigger"
                        type="button"
                        onClick={() => toggleEditing(question.id)}
                        aria-label={`Editar questão ${question.number}`}
                        title={`Editar questão ${question.number}`}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="m4 16.5-.8 4.3 4.3-.8L18 9.5 14.5 6 4 16.5ZM16 4.5 17.5 3a1.5 1.5 0 0 1 2.1 0L21 4.4a1.5 1.5 0 0 1 0 2.1L19.5 8 16 4.5Z" />
                        </svg>
                      </button>}
                      <button
                        className={`classification-trigger${question.classificationConfirmed && isClassificationComplete(question.classification) ? ' is-complete' : ''}${classificationQuestions.includes(question.id) ? ' is-open' : ''}`}
                        type="button"
                        aria-expanded={classificationQuestions.includes(question.id)}
                        aria-controls={`classification-${question.id}`}
                        onClick={() => toggleClassification(question.id)}
                      >
                        {question.classificationConfirmed && isClassificationComplete(question.classification)
                          ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>
                          : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 13 13 20a2 2 0 0 1-3 0l-8-8V3h9l9 7a2 2 0 0 1 0 3Z" /><circle cx="7" cy="7" r="1" /></svg>}
                        Classificação
                      </button>
                      {classificationSaveAttempts.includes(question.id) && selectedQuestions.includes(question.id) && classificationReviewErrors(question).length > 0 && (
                        <div className="classification-review-warning" role="status">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.1" /></svg>
                          <span>{classificationReviewErrors(question).join(' ')}</span>
                        </div>
                      )}
                    </div>
                    {editingQuestions.includes(question.id) ? (
                      <div className="question-editor">
                        <p className="question-edit-hint"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.1" /></svg><span>Revise o enunciado e as alternativas.</span></p>
                        <label className="field-label" htmlFor={`statement-${question.id}`}>Enunciado</label>
                        <textarea
                          ref={element => {
                            if (element) {
                              element.style.height = 'auto'
                              element.style.height = `${element.scrollHeight + 2}px`
                            }
                          }}
                          id={`statement-${question.id}`}
                          className="question-edit"
                          value={question.statement}
                          onChange={(event) => updateQuestion(question.id, { statement: event.target.value })}
                          rows={2}
                        />

                        <div className="question-settings">
                          <div className="answer-field">
                            <label className="field-label" htmlFor={`type-${question.id}`}>Tipo de questão</label>
                            <AnimatedSelect id={`type-${question.id}`} value={question.type}
                              options={[{ value: 'MULTIPLA ESCOLHA', label: 'Múltipla escolha' }, { value: 'DISCURSIVA', label: 'Discursiva (resposta escrita)' }, { value: 'VERDADEIRO OU FALSO', label: 'Verdadeiro ou falso' }]}
                              onChange={value => changeQuestionType(question.id, value as ExtractedQuestion['type'])} />
                          </div>
                          {question.type !== 'DISCURSIVA' && (
                            <div className="answer-field">
                              <label className="field-label" htmlFor={`answer-${question.id}`}>Gabarito</label>
                              <AnimatedSelect id={`answer-${question.id}`} value={question.answer === null ? '' : String(question.answer)}
                                disabled={question.alternatives.length === 0}
                                options={question.alternatives.map((_, index) => ({ value: String(index), label: `Alternativa ${String.fromCharCode(65 + index)}` }))}
                                onChange={value => updateQuestion(question.id, { answer: value === '' ? null : Number(value) })} />
                              {question.alternatives.length === 0 && <small>Adicione alternativas para informar o gabarito.</small>}
                            </div>
                          )}
                        </div>
                        {question.type === 'DISCURSIVA' && <p className="review-note">Resposta escrita. Não exige alternativas nem gabarito de múltipla escolha. Se as alternativas não foram reconhecidas, altere o tipo e adicione-as manualmente.</p>}
                        {question.type !== 'DISCURSIVA' && <>
                          {question.alternatives.length > 0 && (
                            <fieldset className="alternatives-edit">
                              <legend>Alternativas</legend>
                              <p className="alternative-edit-hint">Mínimo de 2 caracteres por alternativa. Campos vazios ou mais curtos serão descartados ao confirmar.</p>
                              {question.alternatives.map((alternative, alternativeIndex) => (
                                <label key={`${question.id}-${alternativeIndex}`} className={`alternative-field ${question.answer === alternativeIndex ? 'correct-alternative-edit' : ''}`}>
                                  <span>{String.fromCharCode(65 + alternativeIndex)}</span>
                                  <input
                                    value={alternative}
                                    aria-label={`Alternativa ${String.fromCharCode(65 + alternativeIndex)}`}
                                    placeholder="Digite a alternativa (mín. 2 caracteres)"
                                    minLength={2}
                                    readOnly={question.type === 'VERDADEIRO OU FALSO'}
                                    onChange={(event) => updateAlternative(question.id, alternativeIndex, event.target.value)}
                                  />
                                  <button
                                    className="alternative-remove"
                                    disabled={question.type === 'VERDADEIRO OU FALSO'}
                                    type="button"
                                    onClick={() => removeAlternative(question.id, alternativeIndex)}
                                    aria-label={`Excluir alternativa ${String.fromCharCode(65 + alternativeIndex)}`}
                                    title="Excluir alternativa"
                                  >
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" /></svg>
                                  </button>
                                </label>
                              ))}
                            </fieldset>
                          )}
                          {question.type !== 'VERDADEIRO OU FALSO' && <div className="alternative-add-row">
                            <input
                              value={alternativeDrafts[question.id] ?? ''}
                              aria-label={`Nova alternativa da questão ${question.number}`}
                              placeholder="Digite o texto da nova alternativa"
                              onChange={(event) => setAlternativeDrafts((current) => ({
                                ...current,
                                [question.id]: event.target.value,
                              }))}
                            />
                            <button
                              className="alternative-add"
                              type="button"
                              disabled={!(alternativeDrafts[question.id] ?? '').trim()}
                              onClick={() => addAlternative(question.id)}
                            >
                              + Adicionar alternativa
                            </button>
                          </div>}
                        </>}
                        <div className="question-image-editor">
                          <span className="field-label">Imagem(ns) de apoio</span>
                          {getQuestionImages(question).map((image, imageIndex) => (
                            <div className="question-image-item" key={`${question.id}-image-${imageIndex}`}>
                              <img
                                className="question-image-preview"
                                src={image}
                                alt={`Imagem de apoio ${imageIndex + 1} da questão ${question.number}`}
                              />
                              <div className="question-image-actions">
                                <label className="alternative-add image-upload-control">
                                  Trocar imagem
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,image/avif"
                                    aria-label={`Trocar imagem ${imageIndex + 1} da questão ${question.number}`}
                                    onChange={(event) => {
                                      void updateQuestionImage(question.id, event.target.files?.[0], imageIndex)
                                      event.target.value = ''
                                    }}
                                  />
                                </label>
                                <button
                                  className="alternative-add remove-image-button"
                                  type="button"
                                  onClick={() => removeQuestionImage(question.id, imageIndex)}
                                >
                                  Remover imagem
                                </button>
                              </div>
                            </div>
                          ))}
                          <label className="alternative-add image-upload-control">
                            {getQuestionImages(question).length ? 'Adicionar outra imagem' : 'Adicionar imagem'}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/avif"
                              aria-label={`Adicionar imagem à questão ${question.number}`}
                              onChange={(event) => {
                                void updateQuestionImage(question.id, event.target.files?.[0])
                                event.target.value = ''
                              }}
                            />
                          </label>
                          <small>JPG, PNG, WebP ou AVIF • até 5 MB</small>
                        </div>
                      </div>
                    ) : (
                      <QuestionPreview question={question} />
                    )}
                    {classificationQuestions.includes(question.id) && (
                      <ClassificationModal id={`classification-${question.id}`} errors={[
                        ...classificationErrors(question.classification),
                        ...(Object.values(question.classification).some(value => value.replace(/\s/g, '').length < 2) ? ['Preencha todos os campos com pelo menos 2 caracteres.'] : []),
                        ...(!['Fácil', 'Média', 'Difícil'].includes(question.classification.difficulty) ? ['Selecione a dificuldade.'] : []),
                      ]} onConfirm={() => {
                        if (!isClassificationComplete(question.classification)) return
                        updateQuestion(question.id, { classificationConfirmed: true })
                        toggleClassification(question.id)
                      }} onClose={() => toggleClassification(question.id)} title={`Classificação da questão ${question.number}`}>
                        <p className="classification-note">Sugestões iniciais por regras locais. Confira e edite antes de salvar; BNCC e descritor só são preenchidos quando aparecem explicitamente no material.</p>
                        <div className="classification-grid">
                          {([
                            ['area', 'Área', 'Digite a área'],
                            ['discipline', 'Disciplina', 'Digite a disciplina'],
                            ['schoolYear', 'Ano/série', 'Digite o ano/série'],
                            ['theme', 'Tema', 'Ex.: Equações'],
                            ['bnccSkill', 'BNCC (habilidades)', 'Ex.: EF09MA01'],
                            ['descriptor', 'Descritor', 'Ex.: D12'],
                          ] as const).map(([field, label, placeholder]) => field === 'area' || field === 'discipline' || field === 'bnccSkill' ? (
                            <ClassificationAutocomplete
                              key={field}
                              label={label}
                              accessibleLabel={`${label} da questão ${question.number}`}
                              placeholder={placeholder}
                              value={question.classification[field]}
                              options={field === 'area' ? classificationAreas : field === 'discipline' ? classificationDisciplines : bnccCodes}
                              isCode={field === 'bnccSkill'}
                              onChange={(value) => updateClassification(question.id, field, value)}
                            />
                          ) : (
                            <label className="classification-field" key={field}>
                              {label}
                              <input
                                required
                                minLength={2}
                                pattern=".*\S.*\S.*"
                                title="Preencha pelo menos 2 caracteres, além de espaços."
                                placeholder={placeholder}
                                value={question.classification[field]}
                                onChange={(event) => updateClassification(question.id, field, event.target.value)}
                                aria-label={`${label} da questão ${question.number}`}
                              />
                            </label>
                          ))}
                          <label className="classification-field">
                            Tipo de questão
                            <AnimatedSelect
                              id={`classification-type-${question.id}`}
                              value={question.classification.questionType}
                              options={[
                                { value: 'Múltipla escolha', label: 'Múltipla escolha' },
                                { value: 'Discursiva', label: 'Discursiva' },
                                { value: 'Verdadeiro ou falso', label: 'Verdadeiro ou falso' },
                              ]}
                              onChange={value => changeQuestionType(question.id, value === 'Discursiva' ? 'DISCURSIVA' : value === 'Verdadeiro ou falso' ? 'VERDADEIRO OU FALSO' : 'MULTIPLA ESCOLHA')}
                            />
                          </label>
                          <label className="classification-field">
                            Dificuldade
                            <AnimatedSelect
                              id={`classification-difficulty-${question.id}`}
                              value={question.classification.difficulty}
                              options={[
                                { value: 'Fácil', label: 'Fácil' },
                                { value: 'Média', label: 'Média' },
                                { value: 'Difícil', label: 'Difícil' },
                              ]}
                              onChange={(value) => updateClassification(question.id, 'difficulty', value)}
                            />
                          </label>
                        </div>
                      </ClassificationModal>
                    )}
                    {editMessages[question.id] && <p className="question-edit-message" role="status"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.1" /></svg><span>{editMessages[question.id]}</span></p>}
                    {question.warnings?.filter(() => question.type === 'MULTIPLA ESCOLHA').map((warning, index) => <p className="question-warning" key={index}>{warning}</p>)}
                    <QuestionInfo question={question} />
                  </motion.article>
                ))}
              </section>
            )}
            {savedQuestions.length > 0 && (
              <p className="saved-summary">Último lote salvo: {savedQuestions.length} questão(ões). Exporte um arquivo para guardar fora deste navegador.</p>
            )}
          </section>
        ) : (
          <>
            <motion.section {...reveal()} className="welcome">
              <div>
                <p className="eyebrow">PAINEL EDUCACIONAL</p>
                <h1>Olá, Reginaldo!</h1>
                <p className="subtitle">
                  Acompanhe os resultados da sua rede e transforme dados em decisões pedagógicas.
                </p>
              </div>
              <button className="primary-button" type="button" onClick={() => setScreen('extraction')}>
                + Novo material
              </button>
            </motion.section>

            <section className="metrics" aria-label="Resumo da rede">
              <motion.article {...reveal()} className="metric-card">
                <span className="metric-icon purple"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6M9 9h.01M15 9h.01M9 12h.01M15 12h.01" /></svg></span>
                <div>
                  <p>Escolas acompanhadas</p>
                  <AnimatedMetric value={12} />
                  <small>+2 este mês</small>
                </div>
              </motion.article>
              <motion.article {...reveal(0.05)} className="metric-card">
                <span className="metric-icon blue"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4H5v17h14V4h-4M9 3h6v4H9zM8 12l2 2 5-5M8 18h8" /></svg></span>
                <div>
                  <p>Avaliações aplicadas</p>
                  <AnimatedMetric value={48} />
                  <small>+8 este mês</small>
                </div>
              </motion.article>
              <motion.article {...reveal(0.1)} className="metric-card">
                <span className="metric-icon green"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20V4M4 20h17M8 16v-4M13 16V8M18 16V5" /></svg></span>
                <div>
                  <p>Média da rede</p>
                  <AnimatedMetric value={72.4} decimals={1} suffix="%" />
                  <small className="positive">+4,2% vs. período anterior</small>
                </div>
              </motion.article>
              <motion.article {...reveal(0.15)} className="metric-card">
                <span className="metric-icon orange"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 10 18H2L12 3ZM12 9v5M12 17h.01" /></svg></span>
                <div>
                  <p>Descritores críticos</p>
                  <AnimatedMetric value={7} digits={2} />
                  <small className="warning">Requer atenção</small>
                </div>
              </motion.article>
            </section>

            <section className="dashboard-grid">
              <motion.article {...reveal()} className="panel performance-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Desempenho da rede</h2>
                    <p>Média geral por período</p>
                  </div>
                  <select aria-label="Período do desempenho" defaultValue="semestre">
                    <option value="semestre">Último semestre</option>
                    <option value="ano">Último ano</option>
                  </select>
                </div>
                <div className="chart" aria-label="Gráfico de desempenho crescente">
                  <div className="chart-lines">
                    <span>80%</span><span>60%</span><span>40%</span><span>20%</span>
                  </div>
                  <div className="bars">
                    {[52, 58, 55, 66, 70, 76].map((height, index) => (
                      <div className="bar-column" key={index}>
                        <motion.div className="bar" style={{ height: `${height}%`, transformOrigin: 'bottom' }}
                          initial={reduceMotion ? false : { scaleY: 0 }}
                          whileInView={{ scaleY: 1 }} viewport={{ once: true }}
                          transition={{ duration: reduceMotion ? 0 : 0.85, delay: reduceMotion ? 0 : index * 0.08, ease: [0.22, 1, 0.36, 1] }} />
                        <span>{['Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out'][index]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.article>

              <motion.article {...reveal(0.06)} className="panel activity-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Atividade recente</h2>
                    <p>Últimas atualizações da plataforma</p>
                  </div>
                  <button className="text-button" type="button">Ver tudo</button>
                </div>
                <ul className="activity-list">
                  <motion.li {...reveal(0.1)}><span className="activity-dot green-dot" /><div><strong>Simulado concluído</strong><small>Escola Horizonte · há 2 horas</small></div></motion.li>
                  <motion.li {...reveal(0.1)}><span className="activity-dot purple-dot" /><div><strong>Novo material processado</strong><small>12 questões extraídas · ontem</small></div></motion.li>
                  <motion.li {...reveal(0.1)}><span className="activity-dot orange-dot" /><div><strong>Alerta de desempenho</strong><small>Descritor EF07MA05 · ontem</small></div></motion.li>
                </ul>
              </motion.article>
            </section>

            <div className={`api-status ${apiStatus}`}>
              <span />
              {apiStatus === 'checking' && 'Conectando à API...'}
              {apiStatus === 'online' && 'API conectada'}
              {apiStatus === 'offline' && 'API offline - confira o backend'}
            </div>
          </>
        )}
      </main>
    </div>
  )
}

export default App
