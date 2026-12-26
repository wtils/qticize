# qticize

Plataforma editorial local-first de resenhas críticas (filmes, séries, animes, mangás, livros, jogos, músicas, HQs, documentários e categorias personalizadas), construída em **HTML, CSS e TypeScript puro** (sem Vite, sem frameworks externos), pronta para **GitHub Pages**.

## Principais recursos

- **Organização completa**: diretórios e subdiretórios aninhados, busca global no topo (`Ctrl+K`), filtros por categoria e status.
- **Avaliação dupla (0.5 a 5.0 estrelas)**:
  - **Nota geral manual** da obra + média das reviews da obra;
  - **Média automática das temporadas e episódios/capítulos**, com média por temporada e opção de nota geral adicional por temporada.
- **Múltiplas reviews** por obra e por capítulo/episódio (organizados manualmente em temporadas/grupos, com capas próprias).
- **Editor estilo Reddit**: negrito, itálico, tachado, títulos, citações, listas, código, divisores, links e **Spoilers interativos (`>!texto!<`)**, com contagem de palavras e tempo de leitura.
- **Ortografia flexível**: corretor nativo do navegador por padrão + **verificador ortográfico offline próprio (PT-BR / EN)** opcional com sugestões e dicionário pessoal personalizável.
- **Compressão PT/EN em 2 estágios**: dicionários léxicos de língua humana (PT/EN) combinados com `deflate-raw`, registro de transições de idioma na DB e **Análise de Armazenamento** completa no menu `⋮`.
- **Compartilhamento seguro via `#hash` + QR Code + Card PNG**:
  - Somente o conteúdo da review, nome de exibição e URLs opcionais de compartilhamento vão no `#hash` (nunca fotos locais ou bio).
  - **Barreira anti-IP phishing**: bloqueia o carregamento automático de imagens/avatares externos até autorização explícita do visitante, com opção de desabilitar/remover links ou bloquear links externos globalmente nas configurações.
- **Temas & Idiomas**: Tema Claro / Tema Escuro e interface completa em Português (PT-BR) e Inglês (EN).

## Desenvolvimento e Build

```bash
npm install
npm run build      # Compila TypeScript puro (tsc) e gera dist/ para web/GitHub Pages
npm run dev        # Faz build e inicia servidor estático local em http://127.0.0.1:4173
npm run typecheck  # Checagem estrita de tipos
```

## Deploy no GitHub Pages

O workflow `.github/workflows/deploy.yml` já está configurado. No repositório do GitHub, basta ir em **Settings → Pages → Source: GitHub Actions** e enviar seus commits para a branch `main`.
