# Segurança

## Reporte responsável

Não publique detalhes exploráveis de uma vulnerabilidade em issue pública. Envie um relato privado ao mantenedor do repositório com:
- componente e versão afetados;
- impacto e pré-condições;
- passos mínimos para reproduzir, sem acessar dados de terceiros;
- evidências sanitizadas e sugestão de correção, se possível.

## Limites conhecidos

Este repositório é um MVP. Antes de produção, ainda são necessários:
- revisão independente de segurança e teste de autorização por objeto;
- rate limiting compartilhado se houver múltiplas instâncias;
- gateway real com verificação de assinatura conforme o contrato oficial, replay protection e reconciliação;
- gestão externa de segredos, TLS, backups externos criptografados e alertas;
- revisão dos fluxos de privacidade, retenção e direitos dos titulares.

Não envie senhas, tokens, cookies, dados de pagamento ou dados pessoais em issues, logs ou relatórios públicos.
