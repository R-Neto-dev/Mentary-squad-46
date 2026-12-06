export type ParsedQuestion = {
  statement: string;
  options: string[];
  answer: number | null;
  type?: 'MULTIPLA ESCOLHA' | 'DISCURSIVA';
  source: { page?: number; row?: number };
  warnings?: string[];
};

// Letras e Índices são interpretados somente como gabaritos explícitos.
// answer_index: base zero. Campos answer/gabarito/resposta: letra ou número base um.
export function readAnswer(value: unknown, count: number, zeroBased = false): number | null {
  if (value === null || value === undefined || value === '') return null;
  const text = String(value).trim().toUpperCase();
  const letter = text.match(/^(?:ALTERNATIVA\s+)?\(?([A-Z])\)?[.)]?$/);
  const index = letter ? letter[1].charCodeAt(0) - 65
    : /^\d+$/.test(text) ? Number(text) - (zeroBased ? 0 : 1) : -1;
  return Number.isInteger(index) && index >= 0 && index < count ? index : null;
}

export function parseQuestionText(text: string): ParsedQuestion[] {
  const result: ParsedQuestion[] = [];
  const explicitQuestionMarkers = /\bquest[aã]o\s*\d{1,4}\b/i.test(text);
  const lines = text.split(/\r?\n/);
  const looseOptionLines = findLooseOptionLines(lines);
  const answerKey = new Map<number, string | null>();
  const candidates = new Map<ParsedQuestion, string[]>();
  const letters = new Map<ParsedQuestion, string[]>();
  const explicitlyNumbered = new WeakSet<ParsedQuestion>();
  let current: ParsedQuestion | undefined;
  let option: number | undefined;
  let page: number | undefined;
  let inKey = false;
  let atPageStart = true;
  const addKey = (number: number, answer: string) => {
    answerKey.set(number, answerKey.has(number) && answerKey.get(number) !== answer ? null : answer);
  };
  const addOption = (question: ParsedQuestion, label: string, value: string) => {
    question.options.push(value.trim());
    letters.get(question)!.push(label.toUpperCase());
  };
  const startQuestion = (number: number, statement: string, isExplicit: boolean) => {
    const inline = splitInlineOptions(statement);
    current = {
      statement: inline?.statement ?? statement.trim(),
      options: [],
      answer: null,
      source: { page, row: number },
    };
    result.push(current);
    candidates.set(current, []);
    letters.set(current, []);
    if (isExplicit) explicitlyNumbered.add(current);
    option = undefined;
    if (inline) {
      inline.options.forEach(({ label, text: value }) => addOption(current!, label, value));
      option = current.options.length - 1;
    }
    atPageStart = false;
  };
  for (const [lineIndex, raw] of lines.entries()) {
    let line = raw.trim();
    if (!line) continue;
    const pageMatch = line.match(/^\[\[PAGE:(\d+)\]\]$/);
    if (pageMatch) {
      page = Number(pageMatch[1]);
      atPageStart = true;
      continue;
    }
    const heading = line.match(/^gabaritos?(?:\s+(?:oficial|das?\s+quest[oõ]es))?\s*[:\-]?\s*(.*)$/i);
    // "Gabarito: B" pertence é questão atual; "Gabarito: 1-A ..." inicia tabela.
    const inlineAnswer = line.match(/^(?:gabarito|resposta(?:\s+correta)?|alternativa\s+correta)\s*[:=\-]\s*(?:alternativa\s+)?\(?([A-Z]|\d{1,2})\)?[.)]?\s*$/i);
    if (inlineAnswer && current && !inKey) {
      candidates.get(current)!.push(inlineAnswer[1].toUpperCase());
      option = undefined;
      continue;
    }
    const explicitStart = line.match(/^quest[aã]o\s*(\d{1,4})[.)\-:]?\s*(.*)$/i);
    if (inKey && explicitStart) inKey = false;
    if (heading && !explicitStart) {
      inKey = true;
      line = heading[1].trim();
      if (!line) continue;
    }
    if (inKey) {
      // Aceita linhas "1-A 2-B", "1. A" e "Q01: C Q02: B".
      const pairPattern = /(?:\bQ(?:UEST[AÃ]O)?\s*)?(\d{1,4})\s*(?:[.\-:)=]\s*|\s+)([A-E]|\d{1,2})\b/gi;
      const pairs = [...line.matchAll(pairPattern)];
      const rest = line.replace(pairPattern, '').replace(/[\s;,|]+/g, '');
      if (pairs.length && !rest) for (const match of pairs) addKey(Number(match[1]), match[2].toUpperCase());
      continue;
    }
    if (explicitStart) {
      startQuestion(Number(explicitStart[1]), explicitStart[2], true);
      continue;
    }
    if (current && looseOptionLines.has(lineIndex)) {
      const looseOption = line.match(/^([A-E])\s+(.+)$/i);
      if (looseOption) {
        addOption(current, looseOption[1]!, looseOption[2]!);
        option = current.options.length - 1;
        atPageStart = false;
        continue;
      }
    }
    if (current && atPageStart && isSectionHeading(line)) continue;
    if (/^texto para a quest[aã]o\s+\d+\s*:/i.test(line)) continue;

    const numberedLine = line.match(/^(\d{1,4})[.)\-:]\s*(.+)$/i);
    if (numberedLine) {
      const number = Number(numberedLine[1]);
      if (
        current &&
        explicitlyNumbered.has(current) &&
        number <= 5 &&
        number === current.options.length + 1
      ) {
        const activeQuestion = current;
        const inlineOptions = splitInlineOptions(line);
        if (inlineOptions && inlineOptions.options[0].label === String(number)) {
          inlineOptions.options.forEach(({ label, text: value }) => addOption(activeQuestion, label, value));
          option = activeQuestion.options.length - 1;
        } else {
          addOption(activeQuestion, String(number), numberedLine[2]);
          option = activeQuestion.options.length - 1;
        }
        atPageStart = false;
        continue;
      }
      if (!explicitQuestionMarkers) {
        startQuestion(number, numberedLine[2], false);
        continue;
      }
    }

    const inlineOptions = splitInlineOptions(line);
    if (current && inlineOptions) {
      if (inlineOptions.statement) {
        if (option === undefined) current.statement += ` ${inlineOptions.statement}`;
        else current.options[option] += ` ${inlineOptions.statement}`;
      }
      inlineOptions.options.forEach(({ label, text: value }) => addOption(current!, label, value));
      option = current.options.length - 1;
      atPageStart = false;
      continue;
    }

    const alternative = line.match(/^(?:\(([A-E])\)|\[([A-E])\]|([A-E])\s*[.)\-:]|([-*])\s+)\s*(.+)$/i);
    if (current && alternative) {
      const label = alternative[1] || alternative[2] || alternative[3] ||
        String.fromCharCode(65 + current.options.length);
      addOption(current, label, alternative[5]);
      option = current.options.length - 1;
      atPageStart = false;
      continue;
    }
    if (current) {
      if (option === undefined) current.statement += ' ' + line;
      else current.options[option] += ' ' + line;
    }
    atPageStart = false;
  }
  const numberCounts = new Map<number,number>();
  for (const q of result) numberCounts.set(q.source.row!, (numberCounts.get(q.source.row!) ?? 0) + 1);
  for (const q of result) {
    q.type = q.options.length ? 'MULTIPLA ESCOLHA' : 'DISCURSIVA';
    if (q.type === 'DISCURSIVA') {
      q.statement = q.statement.replace(/_{3,}/g, '').trim();
      q.answer = null;
      continue;
    }
    const warnings: string[] = [];
    const answers = [...candidates.get(q)!];
    if (answerKey.has(q.source.row!)) {
      const value = answerKey.get(q.source.row!);
      if (numberCounts.get(q.source.row!)! > 1) warnings.push('Numeração repetida: gabarito da tabela não associado.');
      else if (value === null) warnings.push('A tabela contém gabaritos conflitantes.');
      else if (value) answers.push(value);
    }
    const unique = [...new Set(answers)];
    if (unique.length > 1) warnings.push('Gabaritos conflitantes: informe a alternativa correta manualmente.');
    else if (unique.length === 1 && !warnings.length) {
      const index = letters.get(q)!.indexOf(unique[0]);
      if (index >= 0) q.answer = index;
      else warnings.push('O gabarito aponta para uma alternativa não encontrada.');
    }
    if (warnings.length) q.warnings = warnings;
  }
      // Filtra conteúdos que não apresentam características de questões.
  return result.filter((q) => {
    const statement = q.statement.trim();

    if (!statement) return false;

    const hasQuestionMark = statement.includes('?');

    const hasEducationalCommand =
      /\b(explique|descreva|calcule|assinale|marque|identifique|justifique|defina|cite|compare|analise|responda|determine|complete|relacione|classifique|demonstre|resolva|indique|escolha|apresente|escreva|discorra|argumente|elabore|enumere|interprete|exemplifique|afirme)\b/i.test(statement);

    const hasExplicitNumber = explicitlyNumbered.has(q);

    const hasAlternatives =
      q.options.filter((item) => item.trim()).length >= 2;

    return (
      hasQuestionMark ||
      hasEducationalCommand ||
      hasExplicitNumber ||
      (hasAlternatives && (
        statement.endsWith(':') ||
        /\b(afirmar que|correto afirmar|incorreto afirmar|corresponde a|verdadeiro ou falso)\b/i.test(statement)
      ))
    );
  });
}

function findLooseOptionLines(lines: string[]): Set<number> {
  const optionLines = new Set<number>();
  const marker = /^([A-E])\s+(.+)$/i;
  const expected = ["A", "B", "C", "D", "E"];

  for (let start = 0; start < lines.length; start += 1) {
    if (lines[start]?.trim().match(marker)?.[1]?.toUpperCase() !== "A") continue;
    const sequence: number[] = [];
    let nextExpected = 0;
    for (let index = start; index < lines.length && index <= start + 24; index += 1) {
      const candidate = lines[index]!.trim();
      if (/^\[\[PAGE:\d+\]\]$/i.test(candidate) || /^quest[aã]o\s*\d{1,4}\b/i.test(candidate)) break;
      const match = candidate.match(marker);
      if (!match) continue;
      const label = match[1]!.toUpperCase();
      if (label !== expected[nextExpected]) break;
      sequence.push(index);
      nextExpected += 1;
      if (nextExpected === expected.length) break;
    }
    if (sequence.length >= 3) sequence.forEach((index) => optionLines.add(index));
  }
  return optionLines;
}

function splitInlineOptions(
  text: string,
): { statement: string; options: Array<{ label: string; text: string }> } | undefined {
  const marker = /(^|\s)(?:\(([A-E])\)|\[([A-E])\]|([A-E])\s*[.)\-:]|(\d{1,2})\s*[.)\-:])\s*/gi;
  const matches = [...text.matchAll(marker)];
  if (matches.length < 2) return undefined;
  const labels = matches.map((match) => (match[2] || match[3] || match[4] || match[5]).toUpperCase());
  const numeric = /^\d+$/.test(labels[0]);
  if (
    labels.some((label, index) =>
      /^\d+$/.test(label) !== numeric ||
      label !== (numeric ? String(index + 1) : String.fromCharCode(65 + index)),
    )
  ) {
    return undefined;
  }
  const firstIndex = matches[0].index ?? 0;
  const options = matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? text.length;
    return {
      label: labels[index],
      text: text.slice(start, end).trim(),
    };
  });
  return { statement: text.slice(0, firstIndex).trim(), options };
}

function isSectionHeading(line: string): boolean {
  const words = line.split(/\s+/);
  if (words.length < 2 || words.length > 6 || /[.!?:;]$/.test(line)) return false;
  const titleWords = words.filter((word) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(word));
  return titleWords.length >= 2 && titleWords.length / words.length >= 0.5;
}
