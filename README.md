# Livraria Online

Uma livraria independente com curadoria de livros, experiência de compra simples e uma operação administrativa integrada. A aplicação agora é organizada como um monorepo com **frontend React + TypeScript + Vite** e **API Node.js + SQLite**, implantáveis separadamente.

## Arquitetura

```text
.
├── backend/
│   ├── server.js          # API HTTP e regras de negócio
│   ├── extras.js          # Conta, atendimento, devoluções e equipe
│   ├── package.json
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── App.tsx        # Loja, conta e painel administrativo
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── nginx.conf         # SPA + proxy reverso da API
│   ├── package.json
│   └── Dockerfile
├── compose.yaml
├── test.js
└── restore-test.js
```

### Frontend
- React 19, TypeScript e Vite.
- Catálogo responsivo com pesquisa, filtros por gênero e ordenação.
- Páginas de detalhe, sacola, checkout, autenticação, conta e pedidos.
- Área administrativa para livros, pedidos, atendimento e permissões.
- Interface editorial responsiva, capas ilustrativas geradas em CSS e estados de interação acessíveis.

### Backend
- Node.js 24+ e SQLite em WAL.
- API HTTP independente, sessões HttpOnly, autenticação e controle de papéis.
- Catálogo, estoque transacional, pedidos, webhook HMAC, downloads demonstrativos.
- Conta, recuperação de senha, tickets, devoluções, tags e administração.
- Migrações versionadas, rate limiting, validação de origem, logs e backups locais.

## Requisitos

- Node.js 24 ou superior.
- npm 10+ recomendado.
- Docker Engine e Docker Compose para implantação em containers.

## Desenvolvimento local

Na raiz do repositório:

```bash
[ -f .env ] || cp .env.example .env
# Preserve seu SECRET e suas credenciais existentes.
# Ajuste PORT=3001 e BASE_URL=http://localhost:5173 para o modo Vite local.
npm install
npm run dev:api
```

Em outro terminal:

```bash
npm run dev
```

Frontend: http://localhost:5173  
API: http://localhost:3001

O Vite encaminha `/api`, `/webhook` e `/health` para a API local. O `BASE_URL` padrão do `.env.example` já aponta para a origem do frontend (`http://localhost:5173`).

## Build e testes

```bash
npm install
npm test
npm run build
npm run test:restore
```

- `npm test`: testes de integração da API.
- `npm run build`: validação TypeScript e build de produção do frontend.
- `npm run test:restore`: valida um backup SQLite disponível.

## Docker Compose

```bash
[ -f .env ] || cp .env.example .env
# Preserve SECRET e credenciais existentes; ajuste PUBLIC_URL para a origem pública.
docker compose up -d --build
docker compose ps
docker compose logs -f api web
```

A interface fica disponível em http://localhost:3000. O Nginx entrega a SPA e encaminha as rotas da API para o serviço `api`. A API não é publicada diretamente na rede do host. Dados SQLite e backups permanecem em volumes separados.

## Deploy independente

### Frontend
Publique o diretório `frontend` em um host estático compatível com Vite ou use `frontend/Dockerfile`. Configure `VITE_API_URL` com a URL pública da API somente quando ela estiver em outra origem. Para o proxy do Compose, mantenha o valor vazio.

### Backend
Publique `backend/` em um serviço Node.js 24+, execute `npm start` dentro desse workspace e configure:
- `PORT` e `DB`;
- `SECRET`;
- `BASE_URL` com a origem pública do frontend;
- `CORS_ORIGIN` com a origem exata do frontend se frontend e API forem domínios diferentes;
- `BACKUP_DIR`, armazenamento persistente e política de backup externo.

Quando frontend e API estiverem em origens diferentes, cookies de sessão usam `SameSite=None; Secure` em produção. A API precisa estar publicada em HTTPS e CORS deve permitir somente a origem do frontend, com credenciais.

## Variáveis de ambiente

| Variável | Finalidade |
|---|---|
| `NODE_ENV` | `development` ou `production`. |
| `PORT` | Porta da API, padrão 3001. |
| `TRUST_PROXY` | Use `true` somente quando a API estiver atrás de um proxy confiável. |
| `DB` | Caminho do banco SQLite. |
| `SECRET` | Segredo forte para assinatura e proteção de tokens. |
| `BASE_URL` | Origem pública do frontend e links de recuperação. |
| `PUBLIC_URL` | Origem pública injetada pelo Compose como `BASE_URL`. |
| `CORS_ORIGIN` | Origem permitida quando frontend e API são separados. |
| `VITE_API_URL` | URL base da API no build do frontend; vazio usa mesma origem. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Criação inicial do administrador. |
| `BACKUP_DIR` | Diretório dos backups locais. |
| `BACKUP_INTERVAL_HOURS` / `BACKUP_RETENTION_DAYS` | Intervalo e retenção de backups. |

Nunca versione `.env`, bancos, backups, logs ou credenciais.

## Funcionalidades e limites

Pagamentos, frete, e-mail transacional, armazenamento privado de e-books, reembolsos, conciliação e textos legais ainda dependem de fornecedores, credenciais e homologação reais. O webhook HMAC, o frete fixo, o e-mail simulado e o arquivo de download demonstrativo não equivalem a integrações comerciais prontas.

Consulte [OPERACAO.md](OPERACAO.md) para staging, produção, backup, restauração, monitoramento, deploy e rollback.

## Licença

Nenhuma licença de redistribuição foi declarada. Consulte o proprietário antes de reutilizar o projeto.
