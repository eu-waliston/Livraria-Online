# Livraria Online (MVP)

Requer Node.js 24+. Coloque `server.js` e `index.html` na mesma pasta.

    ADMIN_EMAIL=voce@exemplo.com ADMIN_PASSWORD='troque-esta-senha' node server.js

Abra http://localhost:3000. O "Simular pagamento" só funciona fora de produção.

## Falta antes do go-live
- Gateway real (PIX/cartão): criar a cobrança e adaptar `/webhook` ao formato de assinatura dele. Hoje: HMAC-SHA256 no cabeçalho `x-signature`, corpo `{"order":1,"status":"pago"}`. O estorno do dinheiro também precisa ser integrado (o painel só muda o status).
- Frete real (transportadora/agregador), peso e dimensões.
- E-mails, recuperação de senha, compra como visitante, dados cadastrais e suporte.
- Textos legais (privacidade, termos, trocas), FAQ e contato, com revisão jurídica.
- Arquivos reais de e-book em armazenamento privado, com limite de downloads.
- HTTPS (proxy reverso; com proxy, ajustar o limite por IP), `NODE_ENV=production`, `SECRET` forte.
- Backup com teste de restauração, monitoramento, staging e rollback.
- Capas, promoções, gestão de autores, categorias e clientes, papel de operador, SEO e métricas.
- Fluxo de troca, limite de downloads, retenção de dados e revisão de acessibilidade.
- Mais testes (`node --test test.js` cobre só o pagamento) e revisão de segurança.
