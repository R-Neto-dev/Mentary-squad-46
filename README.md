# Mentary

Mentary é uma plataforma do Squad 46 para cadastrar, extrair, revisar e organizar
questões educacionais.

O projeto possui:

- frontend React com Vite;
- API REST em Node.js, Express e TypeScript;
- PostgreSQL;
- extrator de PDF, imagens, DOCX, TXT, CSV, XLS, XLSX e JSON;
- OCR local para PDFs escaneados e imagens;
- classificação inicial das questões por regras locais;
- Swagger para documentação interativa da API.

## Integrantes

- Reginaldo Alves
- Luan Melo Guimarães
- José Guilherme
- Lucas Silva
- Eyck Silva
- Egno Henrique

## Arquitetura

| Serviço | Tecnologia | Porta |
|---|---|---|
| Frontend | React, Vite | `5173` |
| API | Node.js, Express, TypeScript | `3000` |
| Banco | PostgreSQL 16 | `5432` |
| Swagger | Swagger UI | `3000/docs` |

Os serviços são definidos em `docker-compose.yml`. Na rede Docker:

- o frontend encaminha `/api/*` para `http://backend:3000/*`;
- a API acessa o banco em `db:5432`;
- os arquivos enviados ficam no volume Docker `uploads`.

## Pré-requisitos

- Git;
- Docker Desktop com o engine em execução;
- opcional: Node.js 22 e npm, para executar os serviços fora do Docker.

## Executar com Docker

```bash
git clone https://github.com/R-Neto-dev/Mentary-squad-46.git
cd Mentary-squad-46
copy .env.example .env
docker compose up --build
```

No Linux ou macOS, use `cp .env.example .env`.

Os containers podem demorar alguns minutos na primeira execução. Depois:

- Frontend: http://localhost:5173
- API: http://localhost:3000
- Swagger: http://localhost:3000/docs
- Status da API: http://localhost:3000/health
- Status do banco: http://localhost:3000/health/db

Para abrir os logs de um serviço:

```bash
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f db
```

Para reiniciar os containers sem recriar imagens:

```bash
docker compose restart
```

Para derrubar os containers:

```bash
docker compose down
```

Para derrubar os containers e apagar o banco e os uploads:

```bash
docker compose down -v
```

## Configuração das variáveis

Copie `.env.example` para `.env` e ajuste os valores conforme o ambiente.

| Variável | Uso |
|---|---|
| `DB_USER` | usuário administrador do PostgreSQL local |
| `DB_PASSWORD` | senha do PostgreSQL local |
| `DB_NAME` | nome do banco PostgreSQL |
| `DATABASE_URL` | conexão da API com o banco |
| `DB_SSL` | use `true` para conexões SSL, como serviços PostgreSQL gerenciados |
| `DEFAULT_USER_ID` | usuário usado pela API enquanto não existe autenticação |
| `DEFAULT_INSTITUTION_ID` | instituição usada pela API enquanto não existe autenticação |
| `UPLOADS_DIR` | diretório interno dos arquivos enviados |
| `PUBLIC_BASE_URL` | URL pública usada para gerar links de arquivos |

Exemplo para Docker:

```dotenv
DB_USER=mentary
DB_PASSWORD=mentary
DB_NAME=mentary
DATABASE_URL=postgresql://mentary:mentary@db:5432/mentary
DB_SSL=false
DEFAULT_USER_ID=11111111-1111-1111-1111-111111111111
DEFAULT_INSTITUTION_ID=22222222-2222-2222-2222-222222222222
UPLOADS_DIR=/uploads
PUBLIC_BASE_URL=http://localhost:3000
```

Não envie `.env` para o repositório. Ele já está coberto pelo `.gitignore`.

## Banco de dados

Na primeira criação do volume `pgdata`, os scripts de
`database/init/` são executados nesta ordem:

1. `01_schema.sql`: cria as tabelas;
2. `02_seed.sql`: cria dados fictícios de demonstração;
3. `03_question_bank_discursive.sql`: habilita questões discursivas.

Os scripts são executados automaticamente apenas quando o volume do banco ainda
não existe. Ao atualizar uma base já criada, aplique a migration manualmente:

```bash
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/03_question_bank_discursive.sql'
```

## API REST

### Integração pelo frontend

Use URLs relativas com o prefixo `/api`. O proxy do Vite remove `/api` antes
de encaminhar a chamada para a API.

```text
GET /api/questions  ->  GET http://backend:3000/questions
POST /api/extract   ->  POST http://backend:3000/extract
```

Em integrações externas, use diretamente `http://localhost:3000` ou a URL
publicada do backend.

### `GET /health`

Verifica se o processo da API está ativo.

```bash
curl.exe http://localhost:3000/health
```

Resposta:

```json
{
  "status": "ok"
}
```

### `GET /health/db`

Verifica a conexão com PostgreSQL.

```bash
curl.exe http://localhost:3000/health/db
```

Resposta:

```json
{
  "status": "ok",
  "agora": "2026-01-01T12:00:00.000Z"
}
```

### `POST /extract`

Recebe um arquivo no campo multipart `file`, extrai o texto e separa as questões
na resposta. Não salva nem aprova questões automaticamente.

Formatos suportados:

- PDF;
- PNG, JPG/JPEG, WEBP e BMP;
- DOCX;
- TXT;
- CSV;
- XLS e XLSX;
- JSON.

Limite: 10 MB por arquivo.

Exemplo:

```powershell
curl.exe -X POST -F "file=@questoes.pdf" http://localhost:3000/extract
```

Exemplo no frontend ou em JavaScript:

```javascript
const form = new FormData();
form.append("file", arquivoSelecionado);

const response = await fetch("/api/extract", {
  method: "POST",
  body: form,
});

const resultado = await response.json();
```

Estrutura principal da resposta:

```json
{
  "status": "ok",
  "data": {
    "filename": "questoes.pdf",
    "mimetype": "application/pdf",
    "format": "pdf",
    "text": "Texto completo extraído",
    "questions": [
      {
        "statement": "Enunciado da questão",
        "options": ["Alternativa A", "Alternativa B"],
        "answer": 0,
        "source": {
          "page": 2
        },
        "questionType": "Múltipla escolha",
        "classification": {
          "area": "Matemática e suas Tecnologias",
          "discipline": "Matemática",
          "questionType": "Múltipla escolha",
          "schoolYear": "Ensino Médio",
          "theme": "Geometria e medidas",
          "bnccSkill": "Desconhecida",
          "descriptor": "Desconhecido",
          "difficulty": "Fácil"
        }
      }
    ]
  }
}
```

Quando OCR é aplicado, a resposta inclui:

```json
{
  "ocr": {
    "engine": "ocria-nano-1"
  }
}
```

Erros comuns:

| Código | Motivo |
|---|---|
| `400` | campo `file` ausente, arquivo vazio ou maior que 10 MB |
| `415` | formato não suportado |
| `500` | falha interna ao processar ou salvar o arquivo |

### `POST /images`

Salva um PDF, imagem ou documento no volume de uploads e devolve a URL pública.
Aceita até 10 MB.

Formatos:

- PDF;
- JPG/JPEG, PNG, WEBP, BMP e AVIF;
- DOCX;
- TXT;
- CSV;
- XLS e XLSX;
- JSON.

```powershell
curl.exe -X POST -F "file=@figura.png" http://localhost:3000/images
```

Resposta:

```json
{
  "url": "http://localhost:3000/uploads/questionImages/22222222-2222-2222-2222-222222222222/figura.png"
}
```

Os arquivos podem ser consultados pela URL iniciada por `/uploads/`.

### `POST /questions`

Salva uma ou mais questões revisadas no PostgreSQL. O envio exige pelo menos
uma questão no campo `questions`.

```bash
curl.exe -X POST -H "Content-Type: application/json" ^
  -d "{\"source\":\"prova.pdf\",\"questions\":[{\"id\":\"q1\",\"number\":\"1\",\"statement\":\"Quanto é 2 + 2?\",\"alternatives\":[\"3\",\"4\",\"5\"],\"answer\":1,\"type\":\"MULTIPLA ESCOLHA\",\"classification\":{\"area\":\"Matemática e suas Tecnologias\",\"discipline\":\"Matemática\",\"questionType\":\"Múltipla escolha\",\"schoolYear\":\"Ensino Fundamental\",\"theme\":\"Operações\",\"bnccSkill\":\"Desconhecida\",\"descriptor\":\"Desconhecido\",\"difficulty\":\"Fácil\"}}]}" ^
  http://localhost:3000/questions
```

Uma questão pode ser:

- `MULTIPLA ESCOLHA`: exige pelo menos duas alternativas e um índice base 0;
- `DISCURSIVA`: exige `alternatives: []` e `answer: null`.

Campos opcionais úteis:

- `image`: URL de uma imagem principal;
- `images`: lista de URLs;
- `page`: página de origem;
- `warnings`: avisos da extração.

Em caso de sucesso, a API cria um job de extração e devolve status `201`.

### `GET /questions`

Lista as questões agrupadas por lote de salvamento.

```bash
curl.exe http://localhost:3000/questions
```

A resposta contém `data.batches`, com cada lote incluindo `id`, `savedAt`,
`source` e `questions`.

## Extrator e OCR

O extrator tenta primeiro a leitura nativa do arquivo. Quando o PDF não possui
texto suficiente, usa o OCR local OCRia-nano-1 via LiteParse.

- imagens são processadas localmente;
- PDF escaneado é processado localmente;
- na primeira execução, LiteParse pode baixar aproximadamente 60–75 MB de
  modelos para o cache;
- execuções posteriores reutilizam o cache;
- o arquivo não é enviado a um serviço externo de OCR.

Os modelos OCRia-nano-1 têm licença própria voltada a uso pessoal e pesquisa.
Confira a licença antes de distribuir ou usar comercialmente.

As questões recebem sugestões locais de:

- área;
- disciplina;
- ano/série;
- tema;
- dificuldade;
- tipo de questão.

BNCC e descritor ficam como desconhecidos quando não há um código identificado.
Os campos devem ser revisados pelo professor antes do salvamento.

## Executar fora do Docker

### Backend

```bash
cd src/backend
npm install
cp ../../.env.example ../../.env
npm run dev
```

A API local usa a porta `3000`. Ajuste `DATABASE_URL` para apontar a um
PostgreSQL acessível pelo processo local.

### Frontend

```bash
cd src/frontend
npm install
npm run dev
```

O frontend fica em http://localhost:5173 e encaminha `/api` para
`http://localhost:3000`.

## Testes e build

Testes do backend:

```bash
cd src/backend
npm test
```

Build do backend:

```bash
cd src/backend
npm run build
```

Build do frontend:

```bash
cd src/frontend
npm run lint
npm run build
```

## Swagger

Com os containers ativos, acesse http://localhost:3000/docs.

O Swagger permite consultar e testar os endpoints diretamente pelo navegador.

## Fluxo de desenvolvimento

A branch `main` é protegida e recebe alterações somente por Pull Request.

```bash
git checkout main
git pull origin main
git checkout -b feature/USxx-descricao
```

Padrão de branch:

```text
feature/USxx-descricao
fix/USxx-descricao
docs/descricao
```

Commit e Push:

```bash
git add .
git commit -m "feat: adiciona validação de questões"
git push origin feature/USxx-descricao
```

Regras do Pull Request:

- abrir o PR contra `main`;
- referenciar a Issue relacionada, por exemplo `Resolve #12`;
- solicitar revisão de outro integrante;
- não aprovar o próprio PR;
- aguardar os checks/CI configurados;
- remover a branch de origem depois do merge.
