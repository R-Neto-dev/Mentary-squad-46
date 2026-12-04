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
const demoQuestions: ExtractedQuestion[] = [
  { id: 'demo-math', number: '1', statement: 'Uma turma tem 30 estudantes. Se 40% praticam esportes, quantos estudantes praticam esportes?', alternatives: ['10 estudantes', '12 estudantes', '15 estudantes', '18 estudantes'], answer: 1, type: 'MULTIPLA ESCOLHA', classification: { area: 'Matemática', discipline: 'Matemática', questionType: 'Múltipla escolha', schoolYear: '7º ano', theme: 'Porcentagem', bnccSkill: 'EF07MA02', descriptor: 'Porcentagens', difficulty: 'Média' } },
  { id: 'demo-language', number: '2', statement: 'Explique como a leitura pode contribuir para o desenvolvimento do pensamento crítico.', alternatives: [], answer: null, type: 'DISCURSIVA', classification: { area: 'Linguagens', discipline: 'Língua Portuguesa', questionType: 'Discursiva', schoolYear: '9º ano', theme: 'Leitura e argumentação', bnccSkill: 'EF89LP04', descriptor: 'Argumentação', difficulty: 'Média' } },
]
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

export function QuestionLibrary({ data, history, onExtract }: { data: LibraryData; history: boolean; onExtract: () => void }) {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [batchId, setBatchId] = useState<string | null>(null)
  const entries = data.batches.flatMap(batch => batch.questions.map((question, index) => ({ question, batch, key: batch.id + '-' + index })))
  const items = entries.length ? entries : demoQuestions.map(question => ({ question, batch: null, key: question.id }))
  const filtered = items.filter(({ question, batch }) => (!batchId || batch?.id === batchId) && (type === 'all' || question.type === type) && (question.statement + ' ' + question.classification.discipline + ' ' + question.classification.theme).toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  const date = (value: string) => value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Salvo antes da criação do histórico'
  return <section className="library-screen">
    <div className="library-heading"><div><p className="eyebrow">SEUS MATERIAIS</p><h1>{history ? 'Histórico de salvamentos' : 'Banco de questões'}</h1><p className="subtitle">{history ? 'Consulte os lotes que você salvou e revisite suas questões.' : 'Encontre suas questões e mantenha seus materiais organizados.'}</p></div></div>
    <p className="library-storage-note">Salvo neste navegador e dispositivo.</p>
    {history ? <div className="library-history">
      {!data.batches.length && <div className="library-empty"><h2>Seu histórico começa no primeiro salvamento</h2><p>Extraia um material, revise as questões e salve sua seleção.</p><button className="primary-button" onClick={onExtract}>Extrair material</button></div>}
      {data.batches.map(batch => <article className="library-batch" key={batch.id}><div><small>{date(batch.savedAt)}</small><h2>{batch.source}</h2><p>{batch.questions.length} questão(ões) salva(s)</p></div><button className="primary-button" aria-expanded={expanded === batch.id} onClick={() => setExpanded(expanded === batch.id ? null : batch.id)}>{expanded === batch.id ? 'Recolher' : 'Ver questões'}</button>{expanded === batch.id && <div className="saved-question-list">{batch.questions.map((question, i) => <SavedQuestion key={i} question={question} />)}</div>}</article>)}
    </div> : <>
      {!entries.length && <p className="library-example-note">Questões de exemplo. Seus materiais aparecerão aqui após salvar.</p>}
      <div className="library-filters"><label>Buscar questões<input type="search" placeholder="Busque por enunciado, disciplina ou tema" value={search} onChange={e => setSearch(e.target.value)} /></label><label>Tipo<select value={type} onChange={e => setType(e.target.value)}><option value="all">Todos os tipos</option><option value="MULTIPLA ESCOLHA">Múltipla escolha</option><option value="DISCURSIVA">Discursiva</option></select></label>{data.batches.length > 0 && <label>Lote<select value={batchId ?? ''} onChange={e => setBatchId(e.target.value || null)}><option value="">Todos os salvamentos</option>{data.batches.map(batch => <option key={batch.id} value={batch.id}>{batch.source} · {date(batch.savedAt)}</option>)}</select></label>}</div>
      <p className="library-count">{filtered.length} questão(ões) encontrada(s)</p>
      {!filtered.length && <div className="library-empty"><p>Nenhuma questão corresponde aos filtros.</p></div>}
      {filtered.map(({ question, key }) => <div key={key} className="library-entry">
        <SavedQuestion question={question} />
      </div>)}
    </>}
  </section>
}
