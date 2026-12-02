-- =============================================================================
-- Seed de desenvolvimento do Squad 46. Dados fictícios.
-- Os códigos BNCC e SAEB são ILUSTRATIVOS: confira nas matrizes oficiais
-- antes de usar como gabarito.
-- =============================================================================

-- Usuário e instituição fixos usados pela API (ver DEFAULT_USER_ID / DEFAULT_INSTITUTION_ID no .env)
INSERT INTO public.users (user_id, user_name, user_type)
VALUES ('11111111-1111-1111-1111-111111111111', 'Usuário Squad 46', 'USUARIO');

INSERT INTO public.institutions (institution_id, institution_name)
VALUES ('22222222-2222-2222-2222-222222222222', 'Instituição Squad 46');

-- Um job de extração de exemplo
INSERT INTO public.extraction_jobs (job_id, file_name, file_type, status)
VALUES ('33333333-3333-3333-3333-333333333333', 'prova_exemplo.pdf', 'pdf', 'CONCLUIDO');

-- Questões
INSERT INTO public.questions (
  question_id, fk_user_id, fk_institution_id, title, question_type,
  correct_answer_index, answer_options_type, answer_options,
  answers_explanation, subjects, metadata
) VALUES
(
  '44444444-4444-4444-4444-444444444401',
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222',
  '<p>Pedro comprou 4 livros de R$ 15,00 cada e pagou com uma nota de R$ 100,00. Quanto recebeu de troco?</p>',
  'MULTIPLA ESCOLHA', 2, 'TEXTO',
  ARRAY['R$ 25,00', 'R$ 30,00', 'R$ 40,00', 'R$ 60,00'],
  '4 × 15 = 60; 100 − 60 = 40.',
  'Matemática',
  '{"bncc":"EF05MA08","saebDescriptor":"D19","difficulty":"Fácil","assunto":"Problemas com as quatro operações","ano_escolar":"5º ano","tipo":"Múltipla escolha"}'::jsonb
),
(
  '44444444-4444-4444-4444-444444444402',
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222',
  '<p>Leia a frase: "Os alunos chegaram cedo à escola." Qual é o sujeito da oração?</p>',
  'MULTIPLA ESCOLHA', 0, 'TEXTO',
  ARRAY['Os alunos', 'cedo', 'à escola', 'chegaram'],
  'O sujeito é quem pratica a ação de chegar: "Os alunos".',
  'Língua Portuguesa',
  '{"bncc":"EF05LP10","saebDescriptor":"D12","difficulty":"Média","assunto":"Sujeito e predicado","ano_escolar":"5º ano","tipo":"Múltipla escolha"}'::jsonb
),
(
  '44444444-4444-4444-4444-444444444403',
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222',
  '<p>A água no estado líquido pode passar para o estado gasoso por evaporação.</p>',
  'VERDADEIRO OU FALSO', 0, 'TEXTO',
  ARRAY['Verdadeiro', 'Falso'],
  'A evaporação é a passagem do estado líquido para o gasoso.',
  'Ciências',
  '{"bncc":"EF05CI02","saebDescriptor":"D01","difficulty":"Fácil","assunto":"Ciclo da água","ano_escolar":"5º ano","tipo":"Múltipla escolha"}'::jsonb
);

-- Status de revisão
INSERT INTO public.question_review (question_id, job_id, review_status, reviewed_at) VALUES
  ('44444444-4444-4444-4444-444444444401', '33333333-3333-3333-3333-333333333333', 'APROVADA', now()),
  ('44444444-4444-4444-4444-444444444402', '33333333-3333-3333-3333-333333333333', 'PENDENTE', NULL),
  ('44444444-4444-4444-4444-444444444403', '33333333-3333-3333-3333-333333333333', 'PENDENTE', NULL);
