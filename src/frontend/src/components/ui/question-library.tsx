import { QuestionPreview, QuestionInfo } from './question-preview'
import { useState } from 'react'
import type { ExtractedQuestion } from '../../App'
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
function SavedQuestion({ question }: { question: ExtractedQuestion }) {
  return <article className="question-card library-saved-card">
    <div className="saved-question-heading">
      <span className="question-number">{question.number} | Questão</span>
    </div>
    <QuestionPreview question={question} />
    <QuestionInfo question={question} />
    <dl className="saved-classification">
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
    <div className="library-heading"><div><p className="eyebrow">SEUS MATERIAIS</p><h1>{history ? 'Histórico de salvamentos' : 'Banco de questões'}</h1><p className="subtitle">{history ? 'Consulte os lotes que você salvou e revisite suas questões.' : 'Encontre suas questões e mantenha seus materiais organizados.'}</p></div></div>
    <p className="library-storage-note" role={notice ? 'status' : undefined}>{notice || (history ? 'Histórico deste navegador.' : 'Questões carregadas do banco de dados.')}</p>
    {history ? <div className="library-history">
      {!data.batches.length && <div className="library-empty"><h2>Seu histórico começa no primeiro salvamento</h2><p>Extraia um material, revise as questões e salve sua seleção.</p><button className="primary-button" onClick={onExtract}>Extrair material</button></div>}
      {data.batches.map(batch => <article className="library-batch" key={batch.id}><div><small>{date(batch.savedAt)}</small><h2>{batch.source}</h2><p>{batch.questions.length} questão(ões) salva(s)</p></div><button className="primary-button" aria-expanded={expanded === batch.id} onClick={() => setExpanded(expanded === batch.id ? null : batch.id)}>{expanded === batch.id ? 'Recolher' : 'Ver questões'}</button>{expanded === batch.id && <div className="saved-question-list">{batch.questions.map((question, i) => <SavedQuestion key={i} question={question} />)}</div>}</article>)}
    </div> : <>
      {loading && <p role="status" className="library-empty">Carregando questões do banco de dados…</p>}
      {error && <div role="alert" className="library-empty"><p>{error}</p>{onRetry && <button className="primary-button" onClick={onRetry}>Tentar novamente</button>}</div>}
      {!loading && !error && <>
      <div className="library-filters">
        <label>Buscar questões<input type="search" placeholder="Busque por enunciado, matéria ou tema" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label>Matéria<select value={subject} onChange={e => setSubject(e.target.value)}><option value="all">Todas as matérias</option>{subjects.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label>Tipo<select value={type} onChange={e => setType(e.target.value)}><option value="all">Todos os tipos</option><option value="MULTIPLA ESCOLHA">Múltipla escolha</option><option value="DISCURSIVA">Discursiva</option></select></label>
        <label>Ordenar por<select value={sort} onChange={e => setSort(e.target.value)}><option value="recent">Mais recentes</option><option value="oldest">Mais antigas</option></select></label>
        {data.batches.length > 0 && <label>Lote<select value={batchId ?? ''} onChange={e => setBatchId(e.target.value || null)}><option value="">Todos os salvamentos</option>{data.batches.map(batch => <option key={batch.id} value={batch.id}>{batch.source} · {date(batch.savedAt)}</option>)}</select></label>}
      </div>
      <p className="library-count">{filtered.length} questão(ões) encontrada(s)</p>
      {!filtered.length && <div className="library-empty"><h2>{entries.length ? 'Nenhuma questão corresponde aos filtros.' : 'O banco ainda não tem questões salvas.'}</h2><p>Extraia um material e salve as questões selecionadas para encontrá-las aqui.</p><button className="primary-button" onClick={onExtract}>Extrair questões</button></div>}
      {groups.map(group => <section className="library-subject-group" key={group.subject}>
        <h2>{group.subject}</h2>
        {group.entries.map(({ question, key, batch }) => <div key={key} className="library-entry">
          <small>{date(batch.savedAt)} · {batch.source}</small>
          <SavedQuestion question={question} />
        </div>)}
      </section>)}
      </>}
    </>}
  </section>
}
