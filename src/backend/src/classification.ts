import type { ParsedQuestion } from "./question-parser";

export type QuestionClassification = {
  area: string;
  discipline: string;
  questionType: string;
  schoolYear: string;
  theme: string;
  bnccSkill: string;
  descriptor: string;
  difficulty: string;
};

const disciplineRules: Array<{
  discipline: string;
  area: string;
  keywords: RegExp[];
  themes: Array<{ label: string; keywords: RegExp[] }>;
}> = [
  {
    discipline: "Matemática",
    area: "Matemática e suas Tecnologias",
    keywords: [/\bmatem[aá]tica\b/, /\b(?:calcul|soma|divis[aã]o|multiplicaç|subtraç|n[uú]mero|equ[aã]ç|fraç|porcent|probabilidade|geometr|per[ií]metro|estat[ií]stica|funç[aã]o|logaritm|matriz)\w*/],
    themes: [
      { label: "Números e operações", keywords: [/\b(?:fraç|porcent|n[uú]mero|operaç|proporç)\w*/] },
      { label: "Geometria e medidas", keywords: [/\b(?:geometr|per[ií]metro|[aá]rea|volume|tri[aâ]ngulo|medida)\w*/] },
      { label: "Estatística e probabilidade", keywords: [/\b(?:gr[aá]fico|tabela|estat[ií]stica|probabilidade|m[eé]dia aritm[eé]tica)\b/] },
      { label: "Álgebra e funções", keywords: [/\b(?:equ[aã]ç|funç[aã]o|logaritm|matriz|vari[aá]vel)\w*/] },
    ],
  },
  {
    discipline: "Língua Portuguesa",
    area: "Linguagens e suas Tecnologias",
    keywords: [/\b(?:l[ií]ngua portuguesa|portugu[eê]s|gram[aá]tica|lingu[ií]stica|literatura|g[eê]nero textual|figura de linguagem)\b/],
    themes: [
      { label: "Interpretação de texto", keywords: [/\b(?:texto|interpretaç|infer[eê]ncia|ideia central|argumentaç)\w*/] },
      { label: "Gêneros e linguagem", keywords: [/\b(?:g[eê]nero|linguagem|canç[aã]o|poema|cr[oô]nica|carta)\w*/] },
      { label: "Gramática e recursos linguísticos", keywords: [/\b(?:gram[aá]tica|pontuaç|verbo|pronome|sintaxe|sem[aâ]ntica)\w*/] },
    ],
  },
  {
    discipline: "Língua Inglesa",
    area: "Linguagens e suas Tecnologias",
    keywords: [/\b(?:ingl[eê]s|english|according to|what does|which statement|read the text|song lyrics)\b/],
    themes: [{ label: "Interpretação de texto em inglês", keywords: [/\b(?:english|according to|what does|which statement|read the text|song lyrics)\b/] }],
  },
  {
    discipline: "Língua Espanhola",
    area: "Linguagens e suas Tecnologias",
    keywords: [/\b(?:espanhol|espa[nñ]ol|seg[uú]n el texto|qu[eé] significa|lee el texto)\b/],
    themes: [{ label: "Interpretação de texto em espanhol", keywords: [/\b(?:espa[nñ]ol|seg[uú]n el texto|qu[eé] significa|lee el texto)\b/] }],
  },
  {
    discipline: "Biologia",
    area: "Ciências da Natureza e suas Tecnologias",
    keywords: [/\b(?:biologia|c[eé]lula|ecossistema|biodiversidade|gen[eé]tica|evoluç[aã]o|organismo|esp[eé]cie|v[ií]rus)\w*/],
    themes: [
      { label: "Ecologia e meio ambiente", keywords: [/\b(?:ecossistema|biodiversidade|ecologia|meio ambiente|cadeia alimentar)\w*/] },
      { label: "Citologia e genética", keywords: [/\b(?:c[eé]lula|gen[eé]tica|dna|organela|hereditariedade)\w*/] },
      { label: "Saúde e seres vivos", keywords: [/\b(?:v[ií]rus|bact[eé]ria|organismo|esp[eé]cie|sa[uú]de)\w*/] },
    ],
  },
  {
    discipline: "Química",
    area: "Ciências da Natureza e suas Tecnologias",
    keywords: [/\b(?:qu[ií]mica|reaç[aã]o qu[ií]mica|mol[eé]cula|[aá]tomo|subst[aâ]ncia|soluç[aã]o|p[hH]|composto org[aâ]nico)\w*/],
    themes: [
      { label: "Reações e transformações químicas", keywords: [/\b(?:reaç[aã]o|transformaç[aã]o|combust[aã]o|oxidaç[aã]o)\w*/] },
      { label: "Matéria e soluções", keywords: [/\b(?:mol[eé]cula|[aá]tomo|subst[aâ]ncia|soluç[aã]o|p[hH]|concentraç[aã]o)\w*/] },
    ],
  },
  {
    discipline: "Física",
    area: "Ciências da Natureza e suas Tecnologias",
    keywords: [/\b(?:f[ií]sica|velocidade|aceleraç[aã]o|força|energia|pot[eê]ncia|circuito el[eé]trico|resist[eê]ncia el[eé]trica|termodin[aâ]mica|onda sonora)\w*/],
    themes: [
      { label: "Mecânica e movimento", keywords: [/\b(?:velocidade|aceleraç[aã]o|força|movimento|deslocamento|mec[aâ]nica)\w*/] },
      { label: "Energia e eletricidade", keywords: [/\b(?:energia|pot[eê]ncia|circuito|resist[eê]ncia el[eé]trica|corrente el[eé]trica)\w*/] },
      { label: "Ondas e termologia", keywords: [/\b(?:onda|som|calor|temperatura|termodin[aâ]mica)\w*/] },
    ],
  },
  {
    discipline: "História",
    area: "Ciências Humanas e Sociais Aplicadas",
    keywords: [/\b(?:hist[oó]ria|hist[oó]rico|escravid[aã]o|colonizaç[aã]o|imp[eé]rio|revoluç[aã]o|ditadura|estado novo|guerra mundial|idade m[eé]dia)\w*/],
    themes: [{ label: "Processos históricos", keywords: [/\b(?:escravid[aã]o|colonizaç[aã]o|imp[eé]rio|revoluç[aã]o|ditadura|guerra|estado novo|idade m[eé]dia)\w*/] }],
  },
  {
    discipline: "Geografia",
    area: "Ciências Humanas e Sociais Aplicadas",
    keywords: [/\b(?:geografia|territ[oó]rio|mapa|clima|relevo|urbanizaç[aã]o|populaç[aã]o|paisagem|agricultura|migraç[aã]o)\w*/],
    themes: [
      { label: "Espaço geográfico e território", keywords: [/\b(?:territ[oó]rio|mapa|paisagem|regi[aã]o|fronteira)\w*/] },
      { label: "População e urbanização", keywords: [/\b(?:urbanizaç[aã]o|populaç[aã]o|migraç[aã]o|cidade|demografia)\w*/] },
      { label: "Clima e meio ambiente", keywords: [/\b(?:clima|relevo|agricultura|desmatamento|meio ambiente)\w*/] },
    ],
  },
  {
    discipline: "Sociologia",
    area: "Ciências Humanas e Sociais Aplicadas",
    keywords: [/\b(?:sociologia|sociedade|desigualdade|preconceito|identidade social|relaç[aã]o de trabalho|movimento social|cultura)\w*/],
    themes: [{ label: "Sociedade, cultura e cidadania", keywords: [/\b(?:sociedade|desigualdade|preconceito|identidade|trabalho|movimento social|cultura|cidadania)\w*/] }],
  },
  {
    discipline: "Filosofia",
    area: "Ciências Humanas e Sociais Aplicadas",
    keywords: [/\b(?:filosofia|fil[oó]sofo|arist[oó]teles|plat[aã]o|empirismo|[eé]tica|epistemologia|conhecimento)\w*/],
    themes: [{ label: "Ética e conhecimento", keywords: [/\b(?:fil[oó]sofo|arist[oó]teles|plat[aã]o|empirismo|[eé]tica|epistemologia|conhecimento)\w*/] }],
  },
];

const areaHeadings: Array<{ area: string; pattern: RegExp }> = [
  { area: "Linguagens e suas Tecnologias", pattern: /^\s*LINGUAGENS,\s*C[ÓO]DIGOS E SUAS TECNOLOGIAS\s*$/gim },
  { area: "Ciências Humanas e Sociais Aplicadas", pattern: /^\s*CI[ÊE]NCIAS HUMANAS E SUAS TECNOLOGIAS\s*$/gim },
  { area: "Ciências da Natureza e suas Tecnologias", pattern: /^\s*CI[ÊE]NCIAS DA NATUREZA E SUAS TECNOLOGIAS\s*$/gim },
  { area: "Matemática e suas Tecnologias", pattern: /^\s*MATEM[ÁA]TICA E SUAS TECNOLOGIAS\s*$/gim },
];

export function classifyQuestion(
  question: ParsedQuestion,
  sourceText: string,
): QuestionClassification {
  const combined = `${question.statement}\n${question.options.join("\n")}`;
  const normalized = combined.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const matches = disciplineRules
    .map((rule) => ({
      ...rule,
      score: rule.keywords.reduce((count, keyword) => count + Number(keyword.test(normalized)), 0),
    }))
    .filter((rule) => rule.score > 0)
    .sort((a, b) => b.score - a.score);
  const explicitArea = getAreaFromDocument(sourceText, question.source.page);
  const bestMatch = matches[0];
  const discipline = bestMatch &&
      bestMatch.score > (matches[1]?.score ?? 0) &&
      (!explicitArea || bestMatch.area === explicitArea)
    ? bestMatch
    : undefined;
  const explicitTheme = combined.match(/(?:tema|assunto)\s*[:\-]\s*([^\n.;]{3,100})/i)?.[1]?.trim();
  const inferredTheme = discipline?.themes.find((theme) =>
    theme.keywords.some((keyword) => keyword.test(normalized)),
  )?.label;
  const explicitBncc = combined.match(/\bEF\d{2}[A-Z]{2}\d{2}\b/i)?.[0]?.toUpperCase();
  const explicitDescriptor = combined.match(/\b(?:descritor|saeb)\s*[:#\-]?\s*(D\d{1,3})\b/i)?.[1]?.toUpperCase();

  return {
    area: explicitArea ?? discipline?.area ?? "Desconhecida",
    discipline: discipline?.discipline ?? "Desconhecida",
    questionType: question.type === "MULTIPLA ESCOLHA" || question.options.length
      ? "Múltipla escolha"
      : "Discursiva",
    schoolYear: inferSchoolYear(combined, sourceText),
    theme: explicitTheme || inferredTheme || "Desconhecido",
    bnccSkill: explicitBncc ?? "Desconhecida",
    descriptor: explicitDescriptor ?? "Desconhecido",
    difficulty: inferDifficulty(combined),
  };
}

function getAreaFromDocument(sourceText: string, page?: number): string | undefined {
  if (!page) return undefined;
  const pageMarker = `[[PAGE:${page}]]`;
  const pageStart = sourceText.indexOf(pageMarker);
  if (pageStart < 0) return undefined;
  const nextPage = sourceText.indexOf("[[PAGE:", pageStart + pageMarker.length);
  const pageEnd = nextPage < 0 ? sourceText.length : nextPage;
  const throughPage = sourceText.slice(0, pageEnd);
  let latest: { area: string; index: number } | undefined;
  for (const heading of areaHeadings) {
    for (const match of throughPage.matchAll(heading.pattern)) {
      if (!latest || match.index! > latest.index) latest = { area: heading.area, index: match.index! };
    }
  }
  return latest?.area;
}

function inferSchoolYear(questionText: string, sourceText: string): string {
  const explicit = questionText.match(/\b(?:[1-9]º?\s*(?:ano|s[eé]rie)|ensino\s+m[eé]dio|ensino\s+fundamental)\b/i)?.[0];
  if (explicit) return explicit.replace(/\s+/g, " ").trim();
  return /EXAME NACIONAL DO ENSINO M[ÉE]DIO|\bENEM\b/i.test(sourceText)
    ? "Ensino Médio"
    : "Desconhecido";
}

function inferDifficulty(text: string): string {
  const explicit = text.match(/(?:dificuldade|n[ií]vel)\s*[:\-]\s*(f[aá]cil|m[eé]dia|dif[ií]cil)/i)?.[1];
  if (explicit) return explicit[0]!.toLocaleUpperCase("pt-BR") + explicit.slice(1).toLocaleLowerCase("pt-BR");

  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(?:justifique|demonstre|compare criticamente|avalie criticamente|deduza)\b/.test(normalized)) {
    return "Difícil";
  }
  if (/\b(?:quanto|calcule|identifique|assinale|marque|qual das alternativas)\b/.test(normalized) &&
      text.trim().split(/\s+/).length < 45) {
    return "Fácil";
  }
  if (text.trim().split(/\s+/).length >= 45) return "Média";
  return "Desconhecida";
}
