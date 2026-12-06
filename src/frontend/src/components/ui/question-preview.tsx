import type { ExtractedQuestion } from '../../App'

type Props = { question: ExtractedQuestion }

export function getQuestionImages(question: ExtractedQuestion): string[] {
  return [
    ...(question.image ? [question.image] : []),
    ...(question.images ?? []),
  ]
}

export function QuestionPreview({ question }: Props) {
  return (
    <div className="question-preview">
      <p className="question-statement">{question.statement}</p>
      {getQuestionImages(question).map((image, imageIndex) => (
        <img
          className="question-image-preview"
          key={`${question.id}-image-${imageIndex}`}
          src={image}
          alt={`Imagem de apoio ${imageIndex + 1} da questão ${question.number}`}
        />
      ))}
      {question.type === 'MULTIPLA ESCOLHA' && question.alternatives.length > 0 && (
        <ol className="alternatives" type="A">
          {question.alternatives.map((alternative, index) => (
            <li key={`${question.id}-${index}`} className={question.answer === index ? 'correct-alternative' : ''}>
              <span className="alternative-letter" aria-hidden="true">{String.fromCharCode(65 + index)}</span>
              <span className="alternative-text">{alternative}</span>
              {question.answer === index && <span className="correct-indicator"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg><span className="sr-only">Alternativa correta</span></span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function QuestionInfo({ question }: Props) {
  return <small className="question-type"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.1" /></svg><span>{question.type === 'DISCURSIVA' ? 'DISCURSIVA · Resposta escrita · Gabarito de alternativas não se aplica' : `MULTIPLA ESCOLHA · ${question.answer === null ? 'Gabarito não informado' : 'Gabarito: alternativa ' + String.fromCharCode(65 + question.answer)}`}</span></small>
}
