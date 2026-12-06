# Mentary

## Squad 46

**Integrantes:**
- Reginaldo Alves
- Luan Melo Guimarães
- José Guilherme
- Lucas Silva
- Eyck Silva

---

## Como executar o projeto (Docker)

O projeto roda com Docker: um único comando sobe o backend, o frontend e o banco de dados, sem precisar instalar Node, PostgreSQL nem dependências na sua máquina.

### Instalação

1. Instale o [Git](https://git-scm.com/downloads).
2. Instale o [Docker Desktop](https://www.docker.com/products/docker-desktop/) e abra-o. Aguarde o status **Engine running** antes de rodar qualquer comando.

### Subir os containers

```bash
git clone https://github.com/R-Neto-dev/Mentary-squad-46.git
cd Mentary-squad-46
cp .env.example .env
docker compose up --build
```

No Windows (PowerShell), use `copy .env.example .env` no lugar do `cp`.

Na primeira vez demora alguns minutos. Quando aparecerem `API rodando na porta 3000` e o `ready` do Vite, está pronto:

- Frontend: http://localhost:5173
- API: http://localhost:3000
- Swagger: http://localhost:3000/docs
- Teste do banco: http://localhost:3000/health/db

Para testar pelo celular na mesma rede ou via ngrok, exponha a porta `5173` (`ngrok http 5173`). O Vite aceita os domínios padrão do ngrok e encaminha as chamadas `/api` para o backend, então não é preciso expor a porta `3000` em um segundo túnel.

### Extrator de questões (backend)

O endpoint `POST /extract` recebe um arquivo no campo multipart `file` e devolve
uma prévia com o texto extraído e as questões separadas. São aceitos PDF,
imagens (PNG, JPG, WEBP e BMP), DOCX, TXT, CSV, XLSX, XLS e JSON, com limite de 10 MB.
O endpoint `POST /images` também aceita e salva esses formatos, com o mesmo limite de 10 MB.

Exemplo no PowerShell:

```powershell
curl.exe -X POST -F "file=@questoes.pdf" http://localhost:3000/extract
```

O endpoint não grava nem aprova questões: ele apenas prepara a prévia para a
revisão humana e para as próximas etapas do extrator.

Para imagens e PDFs escaneados, o backend usa o OCRia-nano-1 via LiteParse,
executado localmente na CPU. Na primeira extração, o LiteParse baixa os modelos
(cerca de 60–75 MB); depois eles ficam em cache. O documento não é enviado a um
serviço externo. Quando o OCR é usado, a resposta identifica
`data.ocr.engine` como `ocria-nano-1` e mantém o formato `image` ou `pdf-ocr`.
Os pesos do OCRia-nano-1 têm licença própria, voltada a uso pessoal e pesquisa;
consulte a licença antes de distribuir ou usar comercialmente.

As questões extraídas recebem sugestões iniciais de classificação por regras
locais. Área, disciplina, tema e dificuldade são inferidos pelo texto; ano/série
usa informações explícitas do material. BNCC e descritor ficam como desconhecidos
se seus códigos não forem identificados, e o professor pode revisar e editar os
campos antes de salvar ou exportar.

### Banco de questões

Ao clicar em **Salvar selecionadas**, a interface grava a seleção no PostgreSQL
por `POST /questions`. A tela **Banco de questões** carrega os registros por
`GET /questions`, preservando classificação e imagens, agrupando por disciplina
e permitindo buscar e ordenar por data. O **Histórico** continua disponível no
navegador atual.

Em bancos já existentes, aplique a migration para habilitar questões discursivas:

```bash
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/03_question_bank_discursive.sql'
```

### Descer os containers

Pressione `Ctrl+C` no terminal e depois rode:

```bash
docker compose down
```

Para descer e também apagar os dados do banco:

```bash
docker compose down -v
```

---

## Fluxo de desenvolvimento

A branch `main` é protegida e reflete sempre o código validado do projeto. Nenhuma alteração é enviada diretamente para ela: toda mudança passa por uma branch própria e por um Pull Request.

1. Criar uma branch para cada nova funcionalidade ou correção;
2. Utilizar o padrão de nomenclatura: `feature/USxx-descricao` (exemplo: `feature/US05-dashboard-coordenador`);
3. Realizar as alterações e commits na branch criada;
4. Abrir um Pull Request para a branch `main`;
5. Não realizar commits ou pushes diretamente na `main`;
6. Todo código destinado à `main` deve passar pelo fluxo de Pull Request.

### Criando a sua branch

```bash
# 1. Vá para a branch principal e puxe as atualizações
git checkout main
git pull origin main

# 2. Crie a sua branch a partir da main, seguindo o padrão feature/USxx-descricao
git checkout -b feature/US03-extrator-pdf
```

### Enviando o seu trabalho

```bash
git add .
git commit -m "feat: adiciona extração de enunciado e alternativas do PDF"
git push origin feature/US03-extrator-pdf
```

### Regras de Pull Request

* Todo PR deve ter como destino a branch `main`.
* O título do PR deve ser claro e, na descrição, referenciar a Issue relacionada (ex.: `Resolve #12`).
* O PR só pode ser mesclado após passar pela revisão de outro integrante do squad (Code Review). Quem abre o PR não aprova o próprio PR.
* O merge só é feito depois que os checks/CI (quando configurados) estiverem passando.
* Depois do merge, a branch de origem pode ser removida.

A branch `main` está configurada no GitHub com proteção de branch (*Settings → Branches*), exigindo Pull Request para qualquer alteração e bloqueando push direto, inclusive para administradores.