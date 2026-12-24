# Livraria Online

Plataforma de comércio eletrônico para catálogo, venda e operação de uma livraria independente. O projeto utiliza Node.js nativo, SQLite e uma interface web sem framework, mantendo a implantação simples e o custo operacional baixo.

> **Status:** MVP em evolução. O modo de demonstração não equivale a uma operação comercial pronta. Gateway, transportadora, provedor de e-mail, armazenamento privado de e-books, políticas legais e infraestrutura de produção precisam ser configurados e validados antes da abertura ao público.

## Funcionalidades atuais

- Catálogo com pesquisa, filtros, paginação e detalhes dos livros.
- Carrinho e criação de pedidos com idempotência.
- Controle transacional de estoque e cálculo demonstrativo de frete.
- Cadastro, autenticação, sessão e recuperação de senha.
- Área do cliente, histórico de pedidos e suporte.
- Painel administrativo, papéis de acesso, gestão de catálogo e auditoria.
- Fluxo básico de pagamento por webhook HMAC e simulação exclusiva para desenvolvimento.
- Solicitação de devolução e controle de downloads demonstrativos.
- SQLite em modo WAL, migrações versionadas e rotina de backup local com retenção configurável.
- Proteção de sessão por hash, rate limiting por janela, validação de origem e headers HTTP de segurança.

## Requisitos

- Node.js 24 ou superior (usa `node:sqlite`).
- Sistema operacional com suporte ao runtime Node.js.
- Para produção: HTTPS, segredo forte, banco persistente, backup externo, monitoramento e provedor de e-mail/pagamento configurados.

## Execução local

```bash
cp .env.example .env
mkdir -p data
# Edite ADMIN_EMAIL, ADMIN_PASSWORD e SECRET antes de iniciar.
node --env-file=.env server.js
```

A aplicação fica disponível em http://localhost:3000.

Também é possível iniciar sem arquivo de ambiente:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='troque-esta-senha' SECRET='segredo-local-forte' node server.js
```

Não use credenciais de exemplo em ambientes expostos. O usuário administrador inicial é criado somente quando as duas variáveis de administrador são fornecidas e ainda não existe uma conta com aquele e-mail.

## Configuração

| Variável | Finalidade |
|---|---|
| `NODE_ENV` | Use `production` em produção. |
| `PORT` | Porta HTTP, padrão `3000`. |
| `DB` | Caminho do arquivo SQLite persistente. |
| `SECRET` | Segredo aleatório forte para assinatura e proteção de tokens. Obrigatório em produção. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Criação inicial do administrador. |
| `BASE_URL` | URL pública canônica usada em links de recuperação e validação de origem. |
| `TLS_KEY` / `TLS_CERT` | Certificado e chave TLS caso o Node termine HTTPS diretamente. |
| `BACKUP_DIR` | Diretório de backups, padrão `./backups`. |
| `BACKUP_INTERVAL_HOURS` | Intervalo de backup, padrão 24 horas. |
| `BACKUP_RETENTION_DAYS` | Retenção local, padrão 14 dias. |

Nunca versione `.env`, bancos de dados, backups, logs ou credenciais.

## Testes e qualidade

```bash
npm test
```

Os testes automatizados cobrem os fluxos implementados no projeto. Eles não substituem testes de carga, testes end-to-end em navegador, revisão independente de segurança ou homologação com os provedores externos.

## Operação

Consulte [OPERACAO.md](OPERACAO.md) para staging, produção, backup, restauração, monitoramento, deploy e rollback.

## Integrações externas e limites do MVP

- **Pagamentos:** o webhook atual é uma interface técnica com HMAC. Configure o adaptador do gateway escolhido, valide o contrato oficial, eventos, reembolsos, conciliação e idempotência antes de aceitar dinheiro.
- **Frete:** a tabela atual é demonstrativa. Integre uma transportadora/agregador e valide CEP, dimensões, peso, prazos e rastreio.
- **E-mail:** o modo local não comprova entrega. Configure um provedor transacional, retry, observabilidade e templates sem expor tokens nos logs.
- **E-books:** o arquivo servido hoje é demonstrativo. Use armazenamento privado, autorização por pedido, URLs temporárias e política de downloads.
- **Devoluções:** aprovação operacional não deve ser confundida com reembolso financeiro ou logística reversa concluídos.
- **LGPD e textos legais:** política de privacidade, termos, cookies, retenção, direitos do titular e política de troca precisam de revisão jurídica adequada ao negócio.

## Roadmap de evolução

1. Segurança e integridade: sessões, rate limiting, validação de origem, headers, validação de entradas e eventos de pagamento.
2. Engenharia: migrações versionadas, testes de unidade/integração, CI e restauração funcional.
3. Experiência comercial: identidade visual, capas licenciadas, checkout claro, acessibilidade, SEO e painel administrativo utilizável.
4. Integrações: gateway real, frete, e-mail transacional, downloads privados e reembolsos.
5. Operação: Docker, HTTPS, backups externos, monitoramento, staging, carga e recuperação.
6. Lançamento: revisão LGPD/jurídica, catálogo real, homologação de ponta a ponta e procedimentos de atendimento.

As etapas que dependem de contas, credenciais, contratos, conteúdo licenciado ou decisões comerciais devem ser concluídas no ambiente do operador antes do go-live.

## Licença

Nenhuma licença de uso foi declarada até o momento. Consulte o proprietário do repositório antes de redistribuir ou utilizar este código comercialmente.
