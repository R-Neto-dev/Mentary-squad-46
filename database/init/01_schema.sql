-- Usuário e instituição fixos (o projeto não tem login).
CREATE TABLE public.users (
  user_id    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_name  text        NOT NULL,
  user_type  text        NOT NULL DEFAULT 'USUARIO',
  created_at timestamptz NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

CREATE TABLE public.institutions (
  institution_id   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_name text        NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT (now() AT TIME ZONE 'utc')
);

-- Banco de Questões:
-- content_type, fk_content_id e ar_gallery_id existem só por compatibilidade
-- (ficam nulos); na Mentary apontam para as tabelas contents e ar_gallery.
CREATE TABLE public.questions (
  question_id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  fk_user_id                 uuid        NOT NULL REFERENCES public.users(user_id),
  fk_institution_id          uuid        NOT NULL REFERENCES public.institutions(institution_id),
  title                      text        NOT NULL,   -- enunciado em HTML
  question_type              text        NOT NULL,
  content_type               text,
  fk_content_id              uuid,
  correct_answer_index       smallint,               -- base 0; null for discursive questions
  answer_options_type        text        NOT NULL DEFAULT 'TEXTO',
  answer_options             text[]      NOT NULL,
  question_visibility_status text        NOT NULL DEFAULT 'PRIVATE',
  created_at                 timestamptz NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  updated_at                 timestamptz NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  score                      numeric              DEFAULT 1,
  answers_explanation        text,
  ar_gallery_id              uuid,
  subjects                   text,                   -- componente curricular
  metadata                   jsonb,                  -- bncc, saebDescriptor, difficulty, assunto, ano_escolar, tipo

  CONSTRAINT questions_type_chk
    CHECK (question_type IN ('MULTIPLA ESCOLHA', 'VERDADEIRO OU FALSO', 'DISCURSIVA')),
  CONSTRAINT questions_options_type_chk
    CHECK (answer_options_type IN ('TEXTO', 'IMAGEM')),
  CONSTRAINT questions_vf_two_options_chk
    CHECK (question_type <> 'VERDADEIRO OU FALSO' OR cardinality(answer_options) = 2),
  CONSTRAINT questions_answer_index_chk
    CHECK (
      (question_type = 'DISCURSIVA' AND correct_answer_index IS NULL AND cardinality(answer_options) = 0)
      OR
      (question_type <> 'DISCURSIVA' AND correct_answer_index IS NOT NULL
        AND correct_answer_index >= 0 AND correct_answer_index < cardinality(answer_options))
    )
);

CREATE INDEX questions_subjects_idx   ON public.questions (subjects);
CREATE INDEX questions_created_at_idx ON public.questions (created_at DESC);
CREATE INDEX questions_subjects_created_at_idx
  ON public.questions (subjects, created_at DESC);

-- Mantém updated_at atualizado em qualquer UPDATE.
CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = (now() AT TIME ZONE 'utc');
  RETURN NEW;
END $$;

CREATE TRIGGER questions_set_updated_at
  BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Tabelas do módulo do Extrator
-- -----------------------------------------------------------------------------
CREATE TABLE public.extraction_jobs (
  job_id     uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name  text        NOT NULL,
  file_type  text        NOT NULL,                       -- pdf, imagem, csv, xlsx, json
  status     text        NOT NULL DEFAULT 'PROCESSANDO', -- PROCESSANDO | CONCLUIDO | FALHOU
  error      text,
  created_at timestamptz NOT NULL DEFAULT (now() AT TIME ZONE 'utc'),
  CONSTRAINT extraction_jobs_status_chk
    CHECK (status IN ('PROCESSANDO', 'CONCLUIDO', 'FALHOU'))
);

CREATE TABLE public.question_review (
  question_id   uuid        PRIMARY KEY REFERENCES public.questions(question_id) ON DELETE CASCADE,
  job_id        uuid        REFERENCES public.extraction_jobs(job_id) ON DELETE SET NULL,
  review_status text        NOT NULL DEFAULT 'PENDENTE', -- PENDENTE | APROVADA | REJEITADA
  notes         text,
  reviewed_at   timestamptz,
  CONSTRAINT question_review_status_chk
    CHECK (review_status IN ('PENDENTE', 'APROVADA', 'REJEITADA'))
);
