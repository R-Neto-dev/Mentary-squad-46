const assert = require("node:assert/strict");
const test = require("node:test");
const { classifyQuestion } = require("../dist/classification.js");
const { extractFile } = require("../dist/extractor.js");
const { parseQuestionText } = require("../dist/question-parser.js");

test("parses questions and lettered choices from ENEM-style PDF text", () => {
  const text = [
    "[[PAGE:1]]",
    "EXAME NACIONAL DO ENSINO MÉDIO",
    "1. Este caderno contém questões numeradas.",
    "[[PAGE:2]]",
    "LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS",
    "QUESTÃO 01",
    "Qual é a ideia central deste texto?",
    "A resposta um.",
    "B resposta dois.",
    "C resposta três.",
    "D resposta quatro.",
    "E resposta cinco.",
    "QUESTÃO 02",
    "Explique a ideia principal do segundo texto.",
  ].join("\n");

  const questions = parseQuestionText(text);

  assert.equal(questions.length, 2);
  assert.equal(questions[0].source.page, 2);
  assert.equal(questions[0].options.length, 5);
  assert.equal(questions[0].type, "MULTIPLA ESCOLHA");
  assert.equal(questions[1].type, "DISCURSIVA");
});

test("classifies only evidence in the question or source document", () => {
  const sourceText = [
    "[[PAGE:1]]",
    "EXAME NACIONAL DO ENSINO MÉDIO",
    "[[PAGE:2]]",
    "MATEMÁTICA E SUAS TECNOLOGIAS",
  ].join("\n");
  const question = {
    statement: "Calcule a área do triângulo.",
    options: ["12 cm²", "15 cm²"],
    answer: null,
    type: "MULTIPLA ESCOLHA",
    source: { page: 2, row: 1 },
  };

  assert.deepEqual(classifyQuestion(question, sourceText), {
    area: "Matemática e suas Tecnologias",
    discipline: "Matemática",
    questionType: "Múltipla escolha",
    schoolYear: "Ensino Médio",
    theme: "Geometria e medidas",
    bnccSkill: "Desconhecida",
    descriptor: "Desconhecido",
    difficulty: "Fácil",
  });
});

test("keeps repeated ENEM watermarks and page footers out of the last choice", async () => {
  const watermark = "ENEM2024".repeat(40);
  const text = [
    "[[PAGE:9]]",
    "QUESTÃO 09",
    "Qual alternativa está correta?",
    "A alternativa um.",
    "B alternativa dois.",
    "C alternativa três.",
    "D alternativa quatro.",
    "E alternativa cinco.",
    "Questões de 01 a 05 (opção espanhol)",
    "Questões de 46 a 90",
    "*010175AZ9*",
    watermark,
    "LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS E REDAÇÃO • 1º DIA • CADERNO 1 • AZUL • 9",
  ].join("\n");
  const result = await extractFile({
    originalname: "fixture.txt",
    mimetype: "text/plain",
    buffer: Buffer.from(text),
  });

  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].options[4], "alternativa cinco.");
  assert.doesNotMatch(result.questions[0].options[4], /ENEM2024|010175AZ9|CADERNO|Questões de/);
});
