# Operação

## Arquitetura e ambientes

A aplicação possui dois serviços independentes:
- **web:** build estático React/Vite servido pelo Nginx;
- **api:** Node.js 24+ com SQLite e endpoints HTTP.

Em desenvolvimento, o Vite usa proxy para `/api`, `/webhook` e `/health`. Em produção com Compose, o Nginx atende o frontend e encaminha as rotas da API para o serviço interno `api`.

## Desenvolvimento local

```bash
cp .env.example .env
# O `.env.example` já define BASE_URL=http://localhost:5173 para o Vite
npm install
npm run dev:api
```

Em outro terminal:

```bash
npm run dev
```

Frontend: `http://localhost:5173`; API: `http://localhost:3001`.

## Docker Compose

```bash
[ -f .env ] || cp .env.example .env
# Preserve SECRET e credenciais existentes; ajuste PUBLIC_URL para a origem pública
# Para o Compose local, BASE_URL=http://localhost:3000
docker compose up -d --build
docker compose ps
docker compose logs -f api web
```

A porta web é publicada em loopback na porta 3000. A API permanece apenas na rede interna do Compose. O volume `livraria-data` persiste SQLite e logs simulados; `livraria-backups` persiste backups locais. Ambos os serviços usam filesystem somente leitura e capabilities reduzidas.

## Deploy independente

### Frontend
Publique `frontend/` num host estático ou construa `frontend/Dockerfile`. Configure `VITE_API_URL` no momento do build apenas se a API estiver em outro domínio. Com Nginx proxy no mesmo domínio, deixe vazio.

### Backend
Publique `backend/` num runtime Node.js 24+. Configure `PORT`, `DB`, `SECRET`, `BASE_URL`, `BACKUP_DIR` e armazenamento persistente. Se frontend e API tiverem origens distintas:
- configure `CORS_ORIGIN` com a origem exata do frontend;
- configure `VITE_API_URL` com a URL pública da API;
- publique a API em HTTPS;
- permita credenciais CORS apenas para essa origem.

Cookies cross-site usam `SameSite=None; Secure`. Não use curingas para origens com credenciais. `BASE_URL` é também a origem usada nos links de recuperação de senha.

## Segredos e acesso

- Gere `SECRET` com pelo menos 32 bytes aleatórios.
- Restrinja permissões do `.env` (`chmod 600 .env`).
- Não registre tokens de sessão, redefinição, payloads de pagamento ou dados completos de clientes.
- Crie o administrador inicial por variáveis de ambiente e remova as credenciais do ambiente após o bootstrap.
- Exponha o frontend por HTTPS atrás de proxy reverso. Em produção, configure corretamente `X-Forwarded-Proto`.
- Restrinja `CORS_ORIGIN` e `BASE_URL` à origem real do frontend.
- Ative `TRUST_PROXY=true` somente quando a API receber tráfego exclusivamente por um proxy controlado; o Compose já configura o proxy interno.

## Backup e restauração

A API mantém backups SQLite locais em `BACKUP_DIR`, com intervalo e retenção configuráveis. A cópia local não protege contra perda do host: sincronize backups criptografados para armazenamento externo com acesso restrito e política de retenção.

```bash
npm run test:restore
```

O teste valida integridade SQLite, chaves estrangeiras e tabelas esperadas numa cópia isolada. Faça exercícios de recuperação em staging, com conferência de pedidos, itens, usuários, índices e operações de leitura/escrita. Registre RPO/RTO.

## Monitoramento

- Verifique `/health` pelo domínio web e diretamente no serviço de API dentro da rede privada.
- Colete logs JSON, latência, códigos HTTP, falhas de integração, fila de e-mail e resultados de backup.
- Configure alertas para disco, memória, reinícios, falhas de backup, erros 5xx e indisponibilidade.
- Não inclua segredos, cookies, tokens ou dados pessoais nos logs.

## Deploy e rollback

1. Execute CI, build do frontend e testes da API.
2. Faça backup antes da atualização.
3. Publique imagens/tag imutáveis de web e API.
4. Verifique health checks, login, catálogo, checkout de teste e painel administrativo.
5. Em falha, volte às imagens anteriores. Restaure o banco apenas se necessário, pois isso pode descartar pedidos recentes.

## Integrações externas antes do go-live

Gateway de pagamento, transportadora, e-mail transacional, armazenamento privado de e-books e reembolso precisam de credenciais, homologação e testes no ambiente real. O webhook HMAC e as rotinas demonstrativas não substituem integrações certificadas. Revise LGPD, termos, privacidade, trocas, tributação e obrigações comerciais com profissionais responsáveis.
