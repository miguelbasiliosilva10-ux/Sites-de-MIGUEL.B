# Minha Central de Sites

Portal pessoal para organizar e abrir seus sites em um só lugar. Interface pública estática + painel administrativo + API segura em Cloudflare Workers que grava os dados no GitHub.

## O que vem no projeto
- Página pública responsiva, pesquisa instantânea, filtros, cards e contadores.
- Painel separado em `/admin/`: adicionar, editar, excluir, reordenar sites, gerenciar categorias e cor de destaque.
- Upload de logotipos para `assets/logos/`.
- `sites.json` atualizado por commits no GitHub.
- API com autenticação no servidor, cookie HttpOnly/Secure, sessão HMAC, validação, limites e mensagens de conflito.
- Sem senhas ou tokens reais incluídos.

## Publicação rápida
1. Crie um repositório GitHub e envie os arquivos desta pasta para a raiz.
2. Ative GitHub Pages em **Settings → Pages → Deploy from a branch → main → /(root)**.
3. Configure o Cloudflare Worker seguindo [`api/README.md`](api/README.md).
4. Configure a URL do Worker na primeira linha de `admin/admin.js`.
5. Envie essa alteração ao GitHub.
6. Acesse a página pública e o painel em `/admin/`.

## URLs
- Página pública: `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`
- Painel: `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/admin/`

O caminho `/admin/` não aparece na navegação pública, mas não é secreto. A proteção real é a autenticação validada no Worker.

## Personalização e dados
Os dados iniciais estão em `sites.json`. Você pode substituí-los antes de publicar. Depois de configurar a API, faça as alterações pelo painel. O Worker valida os dados e cria commits no repositório.

## Segurança
- Nunca coloque `GITHUB_TOKEN`, `ADMIN_PASSWORD` ou `SESSION_SECRET` em arquivos públicos.
- Restrinja o token fine-grained a um único repositório e à permissão Contents read/write.
- Configure `ALLOWED_ORIGIN` com a origem exata do GitHub Pages ou domínio próprio.
- Configure rate limiting para `/api/login`.
- A senha não é armazenada em JavaScript nem no repositório.

## Observação importante sobre cookies
O painel e o Worker podem estar em domínios diferentes. Alguns navegadores bloqueiam cookies de terceiros mesmo com CORS correto. Se isso ocorrer, a solução recomendada é usar domínio próprio e colocar o Worker sob o mesmo site, ou usar uma camada de proxy/Cloudflare Access. Não desative a segurança do cookie para contornar isso.

## Testes
O projeto foi estruturado para hospedagem estática e execução em Cloudflare Workers. Antes de uso real, siga o teste de publicação e gravação descrito em `api/README.md`. Não há credenciais de produção incluídas.
