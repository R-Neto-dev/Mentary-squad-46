import { parseQuestionText, readAnswer, type ParsedQuestion } from "./question-parser";
import { classifyQuestion, type QuestionClassification } from "./classification";
import { LiteParse, models } from "@llamaindex/liteparse";
import { PDFParse } from "pdf-parse";
import * as XLSX from "xlsx";
import * as mammoth from "mammoth";
import { saveQuestionImage } from "./uploads";

export type ExtractedQuestion = {
  statement: string;
  options: string[];
  answer?: number | null;
  image?: string;
  images?: string[];
  warnings?: string[];
  source: {
    page?: number;
    row?: number;
  };
  confidence?: number;
  questionType?: string;
  classification: QuestionClassification;
};

export type ExtractionResult = {
  filename: string;
  mimetype: string;
  format: string;
  text: string;
  questions: ExtractedQuestion[];
  warnings?: string[];
  ocr?: {
    engine: "ocria-nano-1";
  };
};

let ocrParserPromise: Promise<LiteParse> | undefined;

// Extrai um arquivo e escolhe o leitor adequado ao formato recebido.
export async function extractFile(
  file: Express.Multer.File,
): Promise<ExtractionResult> {
  const extension = file.originalname.split(".").pop()?.toLowerCase() ?? "";

  if (extension === "pdf" || file.mimetype === "application/pdf") {
    // A primeira tentativa é sempre a extração nativa, que é mais rápida e precisa.
    const parser = new PDFParse({ data: file.buffer });
    try {
      const parsed = await parser.getText();
      const text = cleanExtractedText(
        parsed.pages.map((page) => `[[PAGE:${page.num}]]\n${page.text}`).join("\n"),
      );

      // PDF escaneado normalmente não possui camada de texto; nesse caso, usa OCR.
      if (text.length >= 20) {
        const result = buildResult(file, "pdf", text);
        const questionPages = [...new Set(result.questions
          .map((question) => question.source.page)
          .filter((page): page is number => typeof page === "number"))];
        let fallbackPages = 0;
        const unmatchedPages: number[] = [];
        const unassociatedImagePages: number[] = [];

        for (const pageNumber of questionPages) {
          try {
            const imageResult = await parser.getImage({
              partial: [pageNumber],
              imageThreshold: 80,
              imageDataUrl: true,
              imageBuffer: false,
            });
            const page = imageResult.pages.find((item) => item.pageNumber === pageNumber);
            if (page?.images.length) {
              const attached = await attachEmbeddedImages(
                result.questions,
                page,
                file.originalname,
              );
              if (!attached) unassociatedImagePages.push(pageNumber);
            }
          } catch (error) {
            if (!(error instanceof Error) || !/^Image object img_p\d+_\d+ not found$/.test(error.message)) {
              throw error;
            }

            const screenshot = await parser.getScreenshot({
              partial: [pageNumber],
              desiredWidth: 800,
              imageDataUrl: true,
              imageBuffer: false,
            });
            const page = screenshot.pages.find((item) => item.pageNumber === pageNumber);
            if (!page || !(await attachPageScreenshot(
              result.questions,
              pageNumber,
              page.dataUrl,
              file.originalname,
            ))) {
              unmatchedPages.push(pageNumber);
            } else {
              fallbackPages += 1;
            }
          }
        }

        if (fallbackPages) {
          result.warnings = [
            ...(result.warnings ?? []),
            "Algumas imagens foram exibidas como captura da página para preservar as ilustrações do PDF.",
          ];
        }
        if (unmatchedPages.length) {
          result.warnings = [
            ...(result.warnings ?? []),
            `Não foi possível associar automaticamente imagens às questões nas páginas ${unmatchedPages.join(", ")}.`,
          ];
        }
        if (unassociatedImagePages.length) {
          result.warnings = [
            ...(result.warnings ?? []),
            `Há imagens sem associação automática às questões nas páginas ${unassociatedImagePages.join(", ")}.`,
          ];
        }
        return result;
      }

      return await extractPdfWithOcr(file);
    } finally {
      await parser.destroy();
    }
  }

  if (["png", "jpg", "jpeg", "webp", "bmp"].includes(extension) ||
      file.mimetype.startsWith("image/")) {
    const text = await extractOcrText(file.buffer);
    return {
      ...buildResult(file, "image", text),
      ocr: { engine: "ocria-nano-1" },
    };
  }
  // Extrai o texto de documentos Word (.docx).
  if (
    extension === "docx" ||
    file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const result = await mammoth.extractRawText({
      buffer: file.buffer,
    });

    return buildResult(file, "docx", result.value);
  }

  if (["txt"].includes(extension) || file.mimetype === "text/plain") {
    return buildResult(
      file,
      extension === "csv" ? "csv" : "text",
      file.buffer.toString("utf8"),
    );
  }

  if (["csv", "xlsx", "xls"].includes(extension)) {
    const workbook = XLSX.read(file.buffer, { type: "buffer", codepage: 65001 });
    const rows = workbook.SheetNames.flatMap((sheetName) =>
      XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[sheetName],
        { defval: "" },
      ),
    );
    const text = rows.map((row) => Object.values(row).join(" | ")).join("\n");
    return buildResult(file, "spreadsheet", text, rows);
  }

  if (extension === "json" || file.mimetype === "application/json") {
    return buildJsonResult(file);
  }

  throw new UnsupportedFormatError(
    `Formato não suportado: ${extension || file.mimetype || "desconhecido"}`,
  );
}

class UnsupportedFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedFormatError";
  }
}

export function isUnsupportedFormatError(error: unknown): error is UnsupportedFormatError {
  return error instanceof UnsupportedFormatError;
}

// Monta a resposta pública padronizada para todos os formatos textuais.
function buildResult(
  file: Express.Multer.File,
  format: string,
  text: string,
  rows?: Record<string, unknown>[],
): ExtractionResult {
  const cleanedText = cleanExtractedText(text);

  return {
    filename: file.originalname,
    mimetype: file.mimetype,
    format,
    text: cleanedText,
    questions: (rows ? rowsToQuestions(rows) : parseQuestions(cleanedText)).map((question) => ({
      ...question,
      questionType: question.type ?? (question.options.length ? "Múltipla escolha" : "Discursiva"),
      classification: classifyQuestion(question, cleanedText),
    })),
  };
}

// Executa OCR em todas as páginas de um PDF sem camada de texto.
async function extractPdfWithOcr(
  file: Express.Multer.File,
): Promise<ExtractionResult> {
  const text = await extractOcrText(file.buffer);
  return {
    ...buildResult(file, "pdf-ocr", text),
    ocr: { engine: "ocria-nano-1" },
  };
}

async function extractOcrText(input: Buffer): Promise<string> {
  const result = await (await getOcrParser()).parse(input);
  return result.pages
    .map((page) => `[[PAGE:${page.pageNum}]]\n${page.text}`)
    .join("\n");
}

async function getOcrParser(): Promise<LiteParse> {
  if (!ocrParserPromise) {
    ocrParserPromise = models
      .pull("ocria-nano")
      .then(() => new LiteParse({
        ocrEnabled: true,
        ocrBackend: "ocria-nano",
        outputFormat: "text",
      }))
      .catch((error: unknown) => {
        ocrParserPromise = undefined;
        throw error;
      });
  }
  return ocrParserPromise;
}

async function attachEmbeddedImages(
  questions: ExtractedQuestion[],
  page: { pageNumber: number; images: Array<{ name: string; dataUrl: string; width: number; height: number }> },
  originalName: string,
): Promise<boolean> {
  const images = page.images;
  const pageQuestions = questions.filter(
    (question) => question.source.page === page.pageNumber,
  );
  const targets = selectImageQuestions(pageQuestions, images.length);
  if (!targets.length || !images.length) return false;

  const assignments = new Map<ExtractedQuestion, string[]>();
  const savedUrls = await Promise.all(images.map((image, index) =>
    persistImageDataUrl(
      image.dataUrl,
      `${originalName}-page-${page.pageNumber}-${image.name || index + 1}`,
    ),
  ));
  images.forEach((image, index) => {
    if (images.length === 1 && targets.length > 1) {
      for (const target of targets) {
        assignments.set(target, [savedUrls[index]!]);
      }
      return;
    }
    const targetIndex = Math.min(targets.length - 1, Math.floor(index * targets.length / images.length));
    const target = targets[targetIndex]!;
    const assigned = assignments.get(target) ?? [];
    assigned.push(savedUrls[index]!);
    assignments.set(target, assigned);
  });

  for (const [question, dataUrls] of assignments) {
    setQuestionImages(question, dataUrls);
  }
  return true;
}

async function attachPageScreenshot(
  questions: ExtractedQuestion[],
  pageNumber: number,
  dataUrl: string,
  originalName: string,
): Promise<boolean> {
  const pageQuestions = questions.filter(
    (question) => question.source.page === pageNumber,
  );
  const targets = selectImageQuestions(pageQuestions, 1, true);
  if (!targets.length) return false;

  const imageUrl = await persistImageDataUrl(
    dataUrl,
    `${originalName}-page-${pageNumber}-screenshot`,
  );
  targets.forEach((question) => setQuestionImages(question, [imageUrl]));
  return true;
}

function selectImageQuestions(
  pageQuestions: ExtractedQuestion[],
  imageCount: number,
  sharePageScreenshot = false,
): ExtractedQuestion[] {
  const candidates = pageQuestions.flatMap((question, index) => {
    const text = `${question.statement}\n${question.options.join("\n")}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    let score = 0;
    if (/\b(?:grafico|mapa|figura|imagem|imagens|ilustracao|fotografia|foto|desenho|esquema|diagrama|charge|tirinha|cartum|meme|visual|pintura|quadro|celula|inundacao)\w*\b/.test(text)) {
      score += 4;
    }
    if (/\b(?:disponivel em|fonte:)\s*:?\s*(?:https?:\/\/|www\.)/.test(text)) {
      score += 2;
    }
    if (/\boleo sobre tela\b|\bescultura em\b|\bgravura\b/.test(text)) {
      score += 4;
    }
    if (/\b(?:planta|arvore|pessoa|animal|capa)\w*\b/.test(text)) {
      score += 1;
    }
    return score ? [{ question, index, score }] : [];
  });
  if (sharePageScreenshot && candidates.length) {
    return candidates
      .filter((candidate) => candidate.score >= 3)
      .map((candidate) => candidate.question);
  }
  if (!candidates.length) {
    return pageQuestions.length === imageCount ? pageQuestions : [];
  }

  const selected = imageCount === 1
    ? [candidates.reduce((best, candidate) => candidate.score > best.score ? candidate : best)]
    : candidates
      .sort((a, b) => b.score - a.score)
      .slice(0, imageCount);
  return selected
    .sort((a, b) => a.index - b.index)
    .map((candidate) => candidate.question);
}

async function persistImageDataUrl(dataUrl: string, originalName: string): Promise<string> {
  const image = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|avif));base64,([A-Za-z0-9+/=]+)$/);
  if (!image) throw new Error("A imagem extraída do PDF está em um formato inválido.");
  return saveQuestionImage(Buffer.from(image[2]!, "base64"), image[1]!, originalName);
}

function setQuestionImages(question: ExtractedQuestion, imageUrls: string[]): void {
  question.image = imageUrls[0];
  if (imageUrls.length > 1) question.images = imageUrls.slice(1);
}

function buildJsonResult(file: Express.Multer.File): ExtractionResult {
  let value: unknown;
  try {
    value = JSON.parse(file.buffer.toString("utf8").replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("O arquivo JSON não é válido.");
  }

  const items = Array.isArray(value)
    ? value
    : isRecord(value) && Array.isArray(value.questions)
      ? value.questions
      : [value];
  const questions = items.map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`O item ${index + 1} do JSON precisa ser um objeto.`);
    }
    return {
      statement: String(item.statement ?? item.title ?? item.enunciado ?? "").trim(),
      options: toStringArray(item.options ?? item.answer_options ?? item.alternatives),
      answer: readAnswer(item.answer_index ?? item.gabarito ?? item.correct_answer ?? item.resposta ?? item.answer,
        toStringArray(item.options ?? item.answer_options ?? item.alternatives).length, item.answer_index !== undefined),
      source: { row: index + 1 },
    };
  });

  const classifiedQuestions = questions.map((question) => ({
    ...question,
    questionType: question.options.length ? "Múltipla escolha" : "Discursiva",
    classification: classifyQuestion(
      { ...question, type: question.options.length ? "MULTIPLA ESCOLHA" : "DISCURSIVA" },
      JSON.stringify(value),
    ),
  }));

  return {
    filename: file.originalname,
    mimetype: file.mimetype,
    format: "json",
    text: JSON.stringify(value, null, 2),
    questions: classifiedQuestions,
  };
}

function parseQuestions(text: string): ParsedQuestion[] {
  return parseQuestionText(text);
}

function rowsToQuestions(rows: Record<string, unknown>[]): ParsedQuestion[] {
  return rows.map((row, index) => ({
    statement: String(
      row.statement ?? row.title ?? row.enunciado ?? row.question ?? "",
    ).trim(),
    options: toStringArray(row.options ?? row.answer_options ?? row.alternatives),
    answer: readAnswer(row.answer_index ?? row.gabarito ?? row.correct_answer ?? row.resposta ?? row.answer,
      toStringArray(row.options ?? row.answer_options ?? row.alternatives).length, row.answer_index !== undefined),
    source: { row: index + 1 },
  }));
}

// Remove artefatos recorrentes de PDFs, como rodapés e marcadores de paginação.
function cleanExtractedText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    // Remove rodapés que podem aparecer colados ao final de uma alternativa.
    .replace(
      /\s+Avalia(?:ç|c)[aã]o de Conhecimentos\s*[--]\s*Simulado\s+Page\s+\d+\s+of\s+\d+\s*$/i,
      "",
    )
    .split("\n")
    .map((line) => line
      .replace(/(?:ENEM20[2E]4){5,}/gi, " ")
      .replace(/\s+Questões de \d+\s+a\s+\d+(?:\s*\([^)]*\))?\s*$/i, "")
      .replace(/[ \t]+/g, " ")
      .trim())
    .filter((line) => line.length > 0)
    .filter((line) => !/^--\s*\d+\s+of\s+\d+\s*--$/i.test(line))
    .filter((line) => !/^(?:page|página)\s+\d+\s+of\s+\d+$/i.test(line))
    .filter((line) => !/^.{0,120}\b(?:page|página)\s+\d+\s+de\s+\d+\s*$/i.test(line))
    .filter((line) => !/^avaliação de conhecimentos\s*[--]\s*simulado$/i.test(line))
    .filter((line) => !/^\*[A-Z0-9]{6,20}\*$/.test(line))
    .filter((line) => !/^Questões de \d+\s+a\s+\d+(?:\s*\([^)]*\))?$/i.test(line))
    .filter((line) => !/\bDIA\s*[•·]\s*CADERNO\s*\d+.*\b(?:AZUL|VERDE|AMARELO|BRANCO)\b.*\d+\s*$/i.test(line))
    .join("\n")
    .trim();
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== null && item !== undefined)
      .map((item) => String(item).trim())
      .filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value.split(/\s*[|;]\s*/).map((item) => item.trim()).filter(Boolean);
  }
  return [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
