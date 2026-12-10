import { QuestionPreview, QuestionInfo } from './question-preview'
import { useId, useState } from 'react'
import type { ExtractedQuestion } from '../../App'
import { AnimatedSelect } from './animated-select'
import './question-library.css'

export interface LibraryBatch {
  id: string
  savedAt: string
  source: string
  questions: ExtractedQuestion[]
}
export interface LibraryData { batches: LibraryBatch[] }
export function readLibrary(legacy: ExtractedQuestion[]): LibraryData {
  try {
    const raw = localStorage.getItem('mentary-question-library')
    if (raw) {
      const parsed = JSON.parse(raw) as LibraryData
      if (Array.isArray(parsed.batches) && parsed.batches.every(batch => typeof batch.id === 'string' && typeof batch.savedAt === 'string' && Array.isArray(batch.questions) && batch.questions.every(q => typeof q.statement === 'string' && Array.isArray(q.alternatives)))) return parsed
    }
  } catch { /* A biblioteca também funciona com os exemplos em memória. */ }
  return { batches: legacy.length ? [{ id: 'previous', savedAt: '', source: 'Lote salvo anteriormente', questions: legacy }] : [] }
}
function SavedQuestion({ question, source }: { question: ExtractedQuestion; source?: string }) {
  const [showClassification, setShowClassification] = useState(false)
  const classificationId = useId()
  return <article className="question-card library-saved-card">
    <div className={source ? 'library-card-header' : 'saved-question-heading'}>
      <div className={source ? 'question-toolbar library-question-toolbar' : undefined}>
        <span className="question-number">{question.number}° Questão</span>
        {source && (
          <button
            type="button"
            className={`classification-trigger${showClassification ? ' is-open' : ''}`}
            aria-expanded={showClassification}
            aria-controls={classificationId}
            onClick={() => setShowClassification(open => !open)}
          >
            Classificação
          </button>
        )}
      </div>
      {source && <small className="library-question-source">{source}</small>}
    </div>
    <QuestionPreview question={question} />
    <QuestionInfo question={question} />
    <dl
      id={classificationId}
      className={source ? 'saved-classification classification-panel' : 'saved-classification'}
      hidden={Boolean(source) && !showClassification}
    >
      {([
        ['area', 'Área'],
        ['discipline', 'Disciplina'],
        ['schoolYear', 'Ano/série'],
        ['theme', 'Tema'],
        ['bnccSkill', 'BNCC'],
        ['descriptor', 'Descritor'],
        ['difficulty', 'Dificuldade'],
      ] as const).map(([field, label]) => (
        <div key={field}>
          <dt>{label}</dt>
          <dd>{question.classification?.[field]?.trim() || '—'}</dd>
        </div>
      ))}
    </dl>
  </article>
}

export function QuestionLibrary({
  data,
  history,
  onExtract,
  loading = false,
  error = '',
  onRetry,
  notice = '',
}: {
  data: LibraryData
  history: boolean
  onExtract: () => void
  loading?: boolean
  error?: string
  onRetry?: () => void
  notice?: string
}) {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [batchId, setBatchId] = useState<string | null>(null)
  const [subject, setSubject] = useState('all')
  const [sort, setSort] = useState('recent')
  const filterId = useId()
  const entries = data.batches.flatMap(batch => batch.questions.map((question, index) => ({ question, batch, key: batch.id + '-' + index })))
  const subjects = Array.from(new Set(entries.map(({ question }) => question.classification?.discipline?.trim() || 'Matéria não identificada'))).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const filtered = entries
    .filter(({ question, batch }) =>
      (!batchId || batch.id === batchId) &&
      (type === 'all' || question.type === type) &&
      (subject === 'all' || (question.classification?.discipline?.trim() || 'Matéria não identificada') === subject) &&
      `${question.statement} ${question.classification?.discipline ?? ''} ${question.classification?.theme ?? ''} ${question.classification?.area ?? ''}`
        .toLocaleLowerCase('pt-BR')
        .includes(search.toLocaleLowerCase('pt-BR')),
    )
    .sort((a, b) => {
      const difference = new Date(a.batch.savedAt).getTime() - new Date(b.batch.savedAt).getTime()
      return sort === 'recent' ? -difference : difference
    })
  const groups = filtered.reduce<Array<{ subject: string; entries: typeof filtered }>>((result, entry) => {
    const discipline = entry.question.classification?.discipline?.trim() || 'Matéria não identificada'
    let group = result.find((item) => item.subject === discipline)
    if (!group) {
      group = { subject: discipline, entries: [] }
      result.push(group)
    }
    group.entries.push(entry)
    return result
  }, [])
  const date = (value: string) => value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Salvo antes da criação do histórico'
  return <section className="library-screen">
    <div className={history ? 'library-heading' : 'extraction-heading'}>
      <div>
        {history && <p className="eyebrow">SEUS MATERIAIS</p>}
        <h1>{history ? 'Histórico de salvamentos' : 'Banco de questões'}</h1>
        <p className="subtitle">{history ? 'Consulte os lotes que você salvou e revisite suas questões.' : 'Consulte as questões salvas por matéria, tipo ou lote.'}</p>
      </div>
    </div>
    {(notice || history) && <p className="library-storage-note" role={notice ? 'status' : undefined}>{notice || 'Histórico deste navegador.'}</p>}
    {history ? <div className="library-history">
      {!data.batches.length && <div className="library-empty"><h2>Seu histórico começa no primeiro salvamento</h2><p>Extraia um material, revise as questões e salve sua seleção.</p><button className="primary-button" onClick={onExtract}>Extrair material</button></div>}
      {data.batches.map(batch => <article className="library-batch" key={batch.id}><div><small>{date(batch.savedAt)}</small><h2>{batch.source}</h2><p>{batch.questions.length} questão(ões) salva(s)</p></div><button className="primary-button" aria-expanded={expanded === batch.id} onClick={() => setExpanded(expanded === batch.id ? null : batch.id)}>{expanded === batch.id ? 'Recolher' : 'Ver questões'}</button>{expanded === batch.id && <div className="saved-question-list">{batch.questions.map((question, i) => <SavedQuestion key={i} question={question} />)}</div>}</article>)}
    </div> : (
      <section className="questions-result library-results" aria-label="Questões salvas">
        {loading && <p role="status" className="library-feedback">Carregando questões do banco de dados.</p>}
        {error && (
          <div role="alert" className="library-feedback">
            <p>{error}</p>
            {onRetry && <button type="button" className="primary-button" onClick={onRetry}>Tentar novamente</button>}
          </div>
        )}
        {!loading && !error && <>
          <div className="questions-header">
            <div>
              <h2>Questões salvas</h2>
              <p role="status">{filtered.length} {filtered.length === 1 ? 'questão encontrada' : 'questões encontradas'}</p>
            </div>
            <button type="button" className="primary-button save-button" onClick={onExtract}>Extrair questões</button>
          </div>
          <div className="library-filters">
            <div className="library-filter-field library-search">
              <label htmlFor={`${filterId}-search`}>Buscar questões</label>
              <input id={`${filterId}-search`} type="search" placeholder="Enunciado, matéria ou tema" value={search} onChange={event => setSearch(event.target.value)} />
            </div>
            <div className="library-filter-field">
              <label htmlFor={`${filterId}-subject`}>Matéria</label>
              <AnimatedSelect id={`${filterId}-subject`} value={subject} onChange={setSubject} options={[
                { value: 'all', label: 'Todas as matérias' },
                ...subjects.map(item => ({ value: item, label: item })),
              ]} />
            </div>
            <div className="library-filter-field">
              <label htmlFor={`${filterId}-type`}>Tipo</label>
              <AnimatedSelect id={`${filterId}-type`} value={type} onChange={setType} options={[
                { value: 'all', label: 'Todos os tipos' },
                { value: 'MULTIPLA ESCOLHA', label: 'Múltipla escolha' },
                { value: 'DISCURSIVA', label: 'Discursiva' },
                { value: 'VERDADEIRO OU FALSO', label: 'Verdadeiro ou falso' },
              ]} />
            </div>
            <div className="library-filter-field">
              <label htmlFor={`${filterId}-sort`}>Ordenar por</label>
              <AnimatedSelect id={`${filterId}-sort`} value={sort} onChange={setSort} options={[
                { value: 'recent', label: 'Mais recentes' },
                { value: 'oldest', label: 'Mais antigas' },
              ]} />
            </div>
            {data.batches.length > 0 && <div className="library-filter-field">
              <label htmlFor={`${filterId}-batch`}>Lote</label>
              <AnimatedSelect id={`${filterId}-batch`} value={batchId ?? ''} onChange={value => setBatchId(value || null)} options={[
                { value: '', label: 'Todos os salvamentos' },
                ...data.batches.map(batch => ({ value: batch.id, label: `${batch.source} · ${date(batch.savedAt)}` })),
              ]} />
            </div>}
          </div>
          {!filtered.length && (
            <p className="library-feedback library-no-questions">
              {entries.length ? 'Nenhuma questão corresponde aos filtros.' : 'O banco ainda não tem questões salvas.'}
            </p>
          )}
          {groups.map(group => (
            <section className="library-subject-group" key={group.subject}>
              <h3>{group.subject}</h3>
              {group.entries.map(({ question, key, batch }) => (
                <SavedQuestion key={key} question={question} source={`${date(batch.savedAt)} · ${batch.source}`} />
              ))}
            </section>
          ))}
        </>}
      </section>
    )}
  </section>
}
