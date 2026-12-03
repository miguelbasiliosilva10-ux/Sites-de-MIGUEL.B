# Configuração da API — Cloudflare Workers

## 1. Crie o repositório
1. Crie um repositório GitHub (pode ser público para o GitHub Pages).
2. Envie todos os arquivos desta pasta do projeto para a raiz do repositório.
3. Em **Settings → Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
4. Aguarde a publicação. O endereço será semelhante a `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/`.

## 2. Crie o Worker
1. Entre em https://dash.cloudflare.com/ → **Workers & Pages** → **Create** → **Worker**.
2. Crie um Worker e substitua o código pelo conteúdo de `api/worker.js`.
3. Faça Deploy.
4. Em **Settings → Variables and Secrets**, adicione as variáveis abaixo.

### Secrets (marque como Secret)
- `GITHUB_TOKEN`: token fine-grained do GitHub, limitado SOMENTE ao repositório usado, com permissão **Contents: Read and write**. Não use token clássico amplo.
- `ADMIN_PASSWORD`: senha forte e exclusiva para entrar no painel.
- `SESSION_SECRET`: segredo aleatório longo (pelo menos 32 bytes). Gere com um gerenciador de senhas ou `openssl rand -base64 48`.

### Variáveis de texto (Vars)
- `GITHUB_OWNER`: seu nome de usuário ou organização GitHub.
- `GITHUB_REPO`: nome exato do repositório.
- `GITHUB_BRANCH`: `main` (ou a branch usada).
- `SITES_PATH`: `sites.json`
- `ASSETS_PATH`: `assets/logos`
- `ALLOWED_ORIGIN`: origem do site público, SEM barra final. Ex.: `https://SEU-USUARIO.github.io`. Se usar domínio próprio, informe a origem desse domínio.

**Importante:** ALLOWED_ORIGIN é somente a origem (protocolo + domínio), não inclua `/SEU-REPOSITORIO`. Cookies são enviados pelo navegador para o domínio do Worker e o navegador exige HTTPS. Para páginas publicadas em GitHub Pages com domínio `github.io`, o Worker aceita credenciais cross-origin via CORS. Se o navegador bloquear cookies de terceiros, use um domínio próprio para Pages e Worker sob o mesmo site (ou configure Cloudflare Access/um proxy no mesmo domínio).

## 3. Permissões do GitHub
Crie um Fine-grained personal access token em https://github.com/settings/personal-access-tokens/new:
- Repository access: **Only select repositories** → selecione seu repositório.
- Repository permissions → Contents: **Read and write**.
- Metadata: leitura (padrão).
Copie o token uma única vez para o secret `GITHUB_TOKEN`. Nunca o coloque em arquivos do site, HTML ou JavaScript.

## 4. Conecte o painel ao Worker
Abra `admin/admin.js` e substitua a primeira linha:
`const API = (window.CENTRAL_API_URL || "").replace(/\/+$/,"");`
por, por exemplo:
`const API = "https://NOME-DO-WORKER.SUA-CONTA.workers.dev";`
Esse endereço é público e não é uma credencial. Salve e envie o arquivo atualizado ao GitHub.

## 5. Segurança adicional recomendada
- Configure uma regra **Rate Limiting** no Cloudflare para limitar tentativas em `/api/login` (por IP).
- Ative autenticação multifator na conta GitHub e Cloudflare.
- Use uma senha administrativa exclusiva e longa.
- O Worker não retorna nem armazena a senha/token no navegador; a sessão é assinada e enviada em cookie HttpOnly, Secure e SameSite=Strict.
- Não compartilhe o endereço do painel como mecanismo de segurança. A autenticação no Worker é obrigatória.
- O endpoint de logout limpa o cookie. Para revogar sessões ativas imediatamente, troque `SESSION_SECRET`.

## 6. Teste
1. Abra `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/admin/`.
2. Entre com `ADMIN_PASSWORD`.
3. Cadastre um site e clique em **Salvar no GitHub**.
4. Confirme que surgiu um commit no histórico do repositório e que o site aparece na página pública após recarregar.

## Limitações e observações
- A publicação do GitHub Pages pode levar alguns instantes após cada commit.
- O Worker grava `sites.json` e novos arquivos de imagem por meio da GitHub Contents API, criando commits e mantendo histórico.
- Conflitos de atualização são informados; recarregue os dados e tente novamente.
- Para imagens, são aceitos PNG, JPG, WEBP e SVG (com filtragem básica de conteúdo ativo), até 1,5 MB.
- Este projeto usa autenticação por senha com sessão assinada. Para múltiplos administradores, SSO ou auditoria avançada, prefira Cloudflare Access com política de identidade.
