# Operação

## Ambientes

- Desenvolvimento: `cp .env.example .env`, configure um segredo local e execute `node --env-file=.env server.js`.
- Staging: utilize banco e credenciais exclusivos, `NODE_ENV=production`, HTTPS e dados sintéticos. Nunca copie dados pessoais reais sem base legal e controles adequados.
- Produção: execute atrás de proxy reverso HTTPS ou configure `TLS_KEY` e `TLS_CERT`. Configure `BASE_URL` com a origem pública exata.

## Docker

```bash
cp .env.example .env
# Edite SECRET, ADMIN_EMAIL e ADMIN_PASSWORD
docker compose up -d --build
docker compose logs -f livraria
```

O Compose publica a porta somente em loopback. Exponha a aplicação por um proxy HTTPS com limites de requisição. Os volumes persistem banco e backups. A imagem usa usuário sem privilégios, filesystem somente leitura e remove capabilities do container.

## Segredos e acesso

- Gere `SECRET` com gerador criptograficamente seguro (pelo menos 32 bytes aleatórios).
- Restrinja permissões do arquivo `.env` (`chmod 600 .env`).
- Não registre tokens de sessão, redefinição, payloads de pagamento ou dados completos de clientes.
- Crie o administrador inicial por variáveis de ambiente e remova essas variáveis do ambiente após o bootstrap.
- Operadores não devem receber permissões administrativas por conveniência.
- Configure `BASE_URL` para a origem pública e mantenha HTTPS obrigatório em produção.

## Backup e restauração

A aplicação mantém backups SQLite locais em `BACKUP_DIR`, com intervalo e retenção configuráveis. A cópia local não protege contra perda do host: sincronize backups criptografados para armazenamento externo com acesso restrito e política de retenção.

Verifique a cópia mais recente:

```bash
npm run test:restore
```

O teste valida integridade SQLite, chaves estrangeiras e tabelas esperadas numa cópia isolada. Faça também exercícios periódicos de recuperação em staging, com conferência de pedidos, itens, usuários, índices e operação de leitura/escrita. Registre RPO/RTO e mantenha cópias fora do servidor.

## Monitoramento

- Verifique `/health` externamente.
- Colete logs JSON, latência, códigos HTTP, falhas de integração, fila de e-mail e resultados de backup.
- Configure alertas para disco, memória, reinícios, falhas de backup, erros 5xx e indisponibilidade.
- Não inclua segredos, cookies, tokens ou dados pessoais nos logs.

## Deploy e rollback

1. Execute CI e testes em staging.
2. Faça backup antes da atualização.
3. Publique uma versão/tag imutável.
4. Verifique health check, login, catálogo, checkout de teste e painel.
5. Em falha, volte à imagem/tag anterior. Restaure o banco apenas se houver corrupção ou migração incompatível, pois isso pode descartar pedidos recentes.

## Integrações externas antes do go-live

Gateway de pagamento, transportadora, e-mail transacional, armazenamento privado de e-books e reembolso precisam de credenciais, homologação e testes no ambiente real. O webhook HMAC e os dados demonstrativos não substituem integração certificada. A rotina local de e-mail é somente simulação e agora registra metadados, não o conteúdo/token da mensagem. Revise LGPD, termos, privacidade, trocas, tributação e obrigações de comércio eletrônico com profissionais responsáveis.
