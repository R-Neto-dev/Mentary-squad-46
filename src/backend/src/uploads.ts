import { Router } from "express";
import multer from "multer";
import path from "path";
import { mkdir, writeFile } from "fs/promises";

export const UPLOADS_DIR = process.env.UPLOADS_DIR || "/uploads";

const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const INSTITUTION_ID = process.env.DEFAULT_INSTITUTION_ID || "sem-instituicao";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const IMAGE_EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};
const UPLOAD_EXT_BY_MIME: Record<string, string> = {
  ...IMAGE_EXT_BY_MIME,
  "image/bmp": ".bmp",
  "image/x-ms-bmp": ".bmp",
  "application/pdf": ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/json": ".json",
};
const UPLOAD_EXTENSIONS = new Set([
  ...Object.values(UPLOAD_EXT_BY_MIME),
  ".jpg",
  ".jpeg",
]);

function getUploadExtension(originalName: string, mimetype: string): string | undefined {
  const nameExtension = path.extname(originalName).toLowerCase();
  if (UPLOAD_EXTENSIONS.has(nameExtension)) return nameExtension;
  return UPLOAD_EXT_BY_MIME[mimetype];
}

async function saveQuestionFile(
  buffer: Buffer,
  originalName: string,
  extension: string,
  fallbackName: string,
): Promise<string> {
  const base =
    path.parse(originalName).name.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60) || fallbackName;
  const fileName = `${Date.now()}_${base}${extension}`;
  const relDir = path.posix.join("questionImages", INSTITUTION_ID);

  await mkdir(path.join(UPLOADS_DIR, relDir), { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, relDir, fileName), buffer);

  return `${PUBLIC_BASE_URL}/uploads/${relDir}/${fileName}`;
}

/**
 * Salva uma imagem em uploads/questionImages/{institution_id}/{timestamp}_{nome}
 * e devolve a URL pública. O Extrator também pode chamar esta função
 * para as imagens extraídas de PDFs.
 */
export async function saveQuestionImage(
  buffer: Buffer,
  mimetype: string,
  originalName: string
): Promise<string> {
  const ext = IMAGE_EXT_BY_MIME[mimetype];
  if (!ext) throw new Error("Formato não permitido. Use jpg, jpeg, png, webp ou avif.");
  if (buffer.length > MAX_IMAGE_BYTES) throw new Error("Imagem maior que 5 MB.");

  return saveQuestionFile(buffer, originalName, ext, "imagem");
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) =>
    cb(null, getUploadExtension(file.originalname, file.mimetype) !== undefined),
});

export const imagesRouter = Router();

/**
 * @openapi
 * /images:
 *   post:
 *     summary: Envia PDF, imagens, DOCX, TXT, CSV, XLS, XLSX ou JSON (até 10 MB)
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Arquivo salvo
 *       400:
 *         description: Arquivo ausente, formato inválido ou maior que 10 MB
 */
imagesRouter.post("/images", (req, res) => {
  upload.single("file")(req, res, async (err) => {
    if (err) {
      const tooBig = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
      return res.status(400).json({
        message: tooBig ? "O arquivo excede o limite de 10 MB." : "Falha no upload.",
      });
    }
    if (!req.file) {
      return res
        .status(400)
        .json({
          message: "Envie PDF, PNG, JPG, WEBP, BMP, AVIF, DOCX, TXT, CSV, XLS, XLSX ou JSON no campo 'file'.",
        });
    }
    try {
      const extension = getUploadExtension(req.file.originalname, req.file.mimetype);
      if (!extension) {
        return res.status(400).json({ message: "Formato de arquivo não permitido." });
      }
      if (req.file.buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ message: "O arquivo excede o limite de 10 MB." });
      }
      const url = await saveQuestionFile(
        req.file.buffer,
        req.file.originalname,
        extension,
        "arquivo",
      );
      res.status(201).json({ url });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: "Erro ao salvar o arquivo." });
    }
  });
});
