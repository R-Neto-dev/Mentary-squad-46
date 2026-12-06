import { Router, type NextFunction, type Request, type Response } from "express";
import path from "path";
import { pool } from "./db";

type QuestionClassification = {
  area: string;
  discipline: string;
  questionType: string;
  schoolYear: string;
  theme: string;
  bnccSkill: string;
  descriptor: string;
  difficulty: string;
};

type SavedQuestion = {
  id: string;
  number: string;
  statement: string;
  alternatives: string[];
  answer: number | null;
  image?: string;
  images?: string[];
  page?: number;
  warnings?: string[];
  type: "MULTIPLA ESCOLHA" | "DISCURSIVA";
  classification: QuestionClassification;
};

type QuestionBatch = {
  id: string;
  savedAt: string;
  source: string;
  questions: SavedQuestion[];
};

type QuestionRow = {
  question_id: string;
  title: string;
  question_type: string;
  correct_answer_index: number | null;
  answer_options: string[];
  subjects: string | null;
  metadata: unknown;
  created_at: Date;
  job_id: string | null;
  file_name: string | null;
  job_created_at: Date | null;
};

const DEFAULT_USER_ID =
  process.env.DEFAULT_USER_ID ?? "11111111-1111-1111-1111-111111111111";
const DEFAULT_INSTITUTION_ID =
  process.env.DEFAULT_INSTITUTION_ID ?? "22222222-2222-2222-2222-222222222222";

export const questionBankRouter = Router();

questionBankRouter.get(
  "/questions",
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const { rows } = await pool.query<QuestionRow>(`
        SELECT
          q.question_id::text,
          q.title,
          q.question_type,
          q.correct_answer_index,
          q.answer_options,
          q.subjects,
          q.metadata,
          q.created_at,
          r.job_id::text,
          j.file_name,
          j.created_at AS job_created_at
        FROM public.questions q
        LEFT JOIN public.question_review r ON r.question_id = q.question_id
        LEFT JOIN public.extraction_jobs j ON j.job_id = r.job_id
        ORDER BY COALESCE(j.created_at, q.created_at) DESC, q.created_at DESC
      `);

      const batches = new Map<string, QuestionBatch>();
      for (const row of rows) {
        const batchId = row.job_id ?? row.question_id;
        let batch = batches.get(batchId);
        if (!batch) {
          batch = {
            id: batchId,
            savedAt: (row.job_created_at ?? row.created_at).toISOString(),
            source: row.file_name ?? "Questão do banco",
            questions: [],
          };
          batches.set(batchId, batch);
        }
        batch.questions.push(toSavedQuestion(row, batch.questions.length + 1));
      }

      for (const batch of batches.values()) {
        batch.questions.sort((a, b) => Number(a.number) - Number(b.number));
      }

      res.json({ status: "ok", data: { batches: [...batches.values()] } });
    } catch (error) {
      next(error);
    }
  },
);

questionBankRouter.post(
  "/questions",
  async (req: Request, res: Response, next: NextFunction) => {
    const body: unknown = req.body;
    if (!isRecord(body) || !Array.isArray(body.questions) || body.questions.length === 0) {
      res.status(400).json({ message: "Envie ao menos uma questão no campo 'questions'." });
      return;
    }

    const questions = body.questions.map(parseQuestion);
    if (questions.some((question) => question === undefined)) {
      res.status(400).json({ message: "Uma ou mais questões possuem dados inválidos." });
      return;
    }

    const source =
      typeof body.source === "string" && body.source.trim()
        ? body.source.trim()
        : "Questões revisadas";
    const fileType = path.extname(source).slice(1).toLowerCase() || "revisao";
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const job = await client.query<{ job_id: string; created_at: Date }>(
        `INSERT INTO public.extraction_jobs (file_name, file_type, status)
         VALUES ($1, $2, 'CONCLUIDO')
         RETURNING job_id::text, created_at`,
        [source, fileType],
      );
      const batchId = job.rows[0]!.job_id;
      const savedAt = job.rows[0]!.created_at.toISOString();
      const savedQuestions: SavedQuestion[] = [];

      for (const [index, question] of questions.entries()) {
        const classification = question!.classification;
        const metadata = {
          area: classification.area,
          bncc: classification.bnccSkill,
          saebDescriptor: classification.descriptor,
          difficulty: classification.difficulty,
          assunto: classification.theme,
          ano_escolar: classification.schoolYear,
          tipo: classification.questionType,
          classification,
          image: question!.image ?? null,
          images: question!.images ?? [],
          page: question!.page ?? null,
          number: question!.number,
          warnings: question!.warnings ?? [],
          sourceFile: source,
          savedOrder: index + 1,
        };
        const inserted = await client.query<{ question_id: string }>(
          `INSERT INTO public.questions (
             fk_user_id, fk_institution_id, title, question_type,
             correct_answer_index, answer_options_type, answer_options,
             answers_explanation, subjects, metadata
           )
           VALUES ($1, $2, $3, $4, $5, 'TEXTO', $6, NULL, $7, $8::jsonb)
           RETURNING question_id::text`,
          [
            DEFAULT_USER_ID,
            DEFAULT_INSTITUTION_ID,
            question!.statement,
            question!.type,
            question!.answer,
            question!.alternatives,
            classification.discipline || "Desconhecida",
            JSON.stringify(metadata),
          ],
        );
        const questionId = inserted.rows[0]!.question_id;
        await client.query(
          `INSERT INTO public.question_review (question_id, job_id, review_status, reviewed_at)
           VALUES ($1, $2, 'APROVADA', now())`,
          [questionId, batchId],
        );
        savedQuestions.push({ ...question!, id: questionId });
      }

      await client.query("COMMIT");
      res.status(201).json({
        status: "ok",
        data: { id: batchId, savedAt, source, questions: savedQuestions },
      });
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Falha ao desfazer a transação de salvamento de questões.", rollbackError);
      }
      next(error);
    } finally {
      client.release();
    }
  },
);

function parseQuestion(value: unknown): SavedQuestion | undefined {
  if (!isRecord(value) || !isQuestionClassification(value.classification)) return undefined;
  if (
    typeof value.id !== "string" ||
    typeof value.number !== "string" ||
    typeof value.statement !== "string" ||
    !value.statement.trim() ||
    !Array.isArray(value.alternatives) ||
    value.alternatives.some((option) => typeof option !== "string") ||
    (value.type !== "MULTIPLA ESCOLHA" && value.type !== "DISCURSIVA")
  ) {
    return undefined;
  }

  const answer = value.answer;
  if (
    value.type === "MULTIPLA ESCOLHA" &&
    (value.alternatives.length < 2 ||
      typeof answer !== "number" ||
      !Number.isInteger(answer) ||
      answer < 0 ||
      answer >= value.alternatives.length)
  ) {
    return undefined;
  }
  if (value.type === "DISCURSIVA" && value.alternatives.length > 0) return undefined;
  if (answer !== null && answer !== undefined && typeof answer !== "number") return undefined;
  if (value.image !== undefined && typeof value.image !== "string") return undefined;
  if (
    value.images !== undefined &&
    (!Array.isArray(value.images) || value.images.some((image) => typeof image !== "string"))
  ) {
    return undefined;
  }
  if (value.page !== undefined && typeof value.page !== "number") return undefined;
  if (
    value.warnings !== undefined &&
    (!Array.isArray(value.warnings) || value.warnings.some((warning) => typeof warning !== "string"))
  ) {
    return undefined;
  }

  return {
    id: value.id,
    number: value.number,
    statement: value.statement,
    alternatives: value.alternatives,
    answer: typeof answer === "number" ? answer : null,
    ...(typeof value.image === "string" ? { image: value.image } : {}),
    ...(Array.isArray(value.images) ? { images: value.images } : {}),
    ...(typeof value.page === "number" ? { page: value.page } : {}),
    ...(Array.isArray(value.warnings) ? { warnings: value.warnings } : {}),
    type: value.type,
    classification: value.classification,
  };
}

function toSavedQuestion(row: QuestionRow, fallbackNumber: number): SavedQuestion {
  const metadata = isRecord(row.metadata) ? row.metadata : {};
  const storedClassification = isRecord(metadata.classification) ? metadata.classification : {};
  const classification: QuestionClassification = {
    area: stringOr(storedClassification.area, stringOr(metadata.area, "Desconhecida")),
    discipline: stringOr(storedClassification.discipline, row.subjects ?? "Desconhecida"),
    questionType: stringOr(
      storedClassification.questionType,
      stringOr(metadata.tipo, row.question_type === "DISCURSIVA" ? "Discursiva" : "Múltipla escolha"),
    ),
    schoolYear: stringOr(storedClassification.schoolYear, stringOr(metadata.ano_escolar, "Desconhecido")),
    theme: stringOr(storedClassification.theme, stringOr(metadata.assunto, "Desconhecido")),
    bnccSkill: stringOr(storedClassification.bnccSkill, stringOr(metadata.bncc, "Desconhecida")),
    descriptor: stringOr(
      storedClassification.descriptor,
      stringOr(metadata.saebDescriptor, "Desconhecido"),
    ),
    difficulty: stringOr(storedClassification.difficulty, stringOr(metadata.difficulty, "Desconhecida")),
  };
  const image = stringOrUndefined(metadata.image);
  const images = Array.isArray(metadata.images)
    ? metadata.images.filter((item): item is string => typeof item === "string")
    : [];
  const page = typeof metadata.page === "number" ? metadata.page : undefined;
  const warnings = Array.isArray(metadata.warnings)
    ? metadata.warnings.filter((item): item is string => typeof item === "string")
    : undefined;

  return {
    id: row.question_id,
    number: stringOr(metadata.number, String(fallbackNumber)),
    statement: stripHtml(row.title),
    alternatives: row.answer_options,
    answer: row.correct_answer_index,
    ...(image ? { image } : {}),
    ...(images.length ? { images } : {}),
    ...(page === undefined ? {} : { page }),
    ...(warnings?.length ? { warnings } : {}),
    type: row.question_type === "DISCURSIVA" ? "DISCURSIVA" : "MULTIPLA ESCOLHA",
    classification,
  };
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function stripHtml(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isQuestionClassification(value: unknown): value is QuestionClassification {
  if (!isRecord(value)) return false;
  return [
    "area",
    "discipline",
    "questionType",
    "schoolYear",
    "theme",
    "bnccSkill",
    "descriptor",
    "difficulty",
  ].every((field) => typeof value[field] === "string");
}
