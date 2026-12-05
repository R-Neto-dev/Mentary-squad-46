BEGIN;

ALTER TABLE public.questions
  ALTER COLUMN correct_answer_index DROP NOT NULL;

ALTER TABLE public.questions
  DROP CONSTRAINT IF EXISTS questions_type_chk;
ALTER TABLE public.questions
  ADD CONSTRAINT questions_type_chk
  CHECK (question_type IN ('MULTIPLA ESCOLHA', 'VERDADEIRO OU FALSO', 'DISCURSIVA'));

ALTER TABLE public.questions
  DROP CONSTRAINT IF EXISTS questions_answer_index_chk;
ALTER TABLE public.questions
  ADD CONSTRAINT questions_answer_index_chk
  CHECK (
    (question_type = 'DISCURSIVA' AND correct_answer_index IS NULL AND cardinality(answer_options) = 0)
    OR
    (question_type <> 'DISCURSIVA' AND correct_answer_index IS NOT NULL
      AND correct_answer_index >= 0 AND correct_answer_index < cardinality(answer_options))
  );

CREATE INDEX IF NOT EXISTS questions_subjects_created_at_idx
  ON public.questions (subjects, created_at DESC);

COMMIT;
