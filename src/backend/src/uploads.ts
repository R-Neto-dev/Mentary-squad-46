import { Router } from "express";
import multer from "multer";
import path from "path";
import { mkdir, writeFile } from "fs/promises";

export const UPLOADS_DIR = process.env.UPLOADS_DIR || "/uploads";

const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const INSTITUTION_ID = process.env.DEFAULT_INSTITUTION_ID || "sem-instituicao";

const MAX_BYTES = 5 * 1024 * 1024;
const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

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
  const ext = EXT_BY_MIME[mimetype];
  if (!ext) throw new Error("Formato não permitido. Use jpg, jpeg, png, webp ou avif.");
  if (buffer.length > MAX_BYTES) throw new Error("Imagem maior que 5 MB.");

  const base =
    path.parse(originalName).name.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60) || "imagem";
  const fileName = `${Date.now()}_${base}${ext}`;
  const relDir = path.posix.join("questionImages", INSTITUTION_ID);

  await mkdir(path.join(UPLOADS_DIR, relDir), { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, relDir, fileName), buffer);

  return `${PUBLIC_BASE_URL}/uploads/${relDir}/${fileName}`;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype in EXT_BY_MIME),
});

export const imagesRouter = Router();

/**
 * @openapi
 * /images:
 *   post:
 *     summary: Envia uma imagem de questão e devolve a URL pública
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
 *         description: Imagem salva
 *       400:
 *         description: Arquivo ausente, formato inválido ou maior que 5 MB
 */
imagesRouter.post("/images", (req, res) => {
  upload.single("file")(req, res, async (err) => {
    if (err) {
      const tooBig = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
      return res.status(400).json({ message: tooBig ? "Imagem maior que 5 MB." : "Falha no upload." });
    }
    if (!req.file) {
      return res
        .status(400)
        .json({ message: "Envie o campo 'file' com jpg, jpeg, png, webp ou avif." });
    }
    try {
      const url = await saveQuestionImage(req.file.buffer, req.file.mimetype, req.file.originalname);
      res.status(201).json({ url });
    } catch (e) {
      console.error(e);
      res.status(500).json({ message: "Erro ao salvar a imagem." });
    }
  });
});
