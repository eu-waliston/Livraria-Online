# Operação
- Staging: rode com `DB=staging.db PORT=3001 SECRET=...`; produção com `NODE_ENV=production DB=loja.db`.
- HTTPS: defina `TLS_KEY`, `TLS_CERT` e `BASE_URL` (ou use proxy reverso).
- Monitoramento: aponte um verificador externo para `/health` e alerte se falhar. Logs saem em JSON.
- Deploy: publique por tag do git e copie o banco antes. Teste em staging.
- Rollback: pare o serviço, volte à tag anterior e inicie. Restaure o banco só se houver dano, pois pedidos recentes seriam perdidos.
- E-mails simulados ficam em `emails.log`, que contém links de senha: restrinja o acesso.
