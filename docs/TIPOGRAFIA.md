# Tipografia

**Fonte principal (todo o site):** Manrope — sans-serif geométrica moderna, de aparência atual e premium, ótima leitura em telas e em tamanhos pequenos.
Usada em títulos, texto e interface, em fonte **variável** (um único arquivo, pesos 200–800), subconjunto latino (cobre os acentos de pt/es/it).
É **hospedada por nós** (pacote `@fontsource-variable/manrope` + `next/font/local`): o build não baixa nada do Google e o visitante não faz requisição a terceiros (privacidade/LGPD). A CSP não libera `fonts.googleapis.com`/`fonts.gstatic.com`.

## Regras
- Títulos (`h1`–`h3`): peso 600, `letter-spacing` -0,03 em, entrelinha 1,08. Corpo: peso 400, rótulos: 500.
- Manrope **não tem itálico**: não use `italic` (o navegador inventaria uma inclinação). Para destaque use peso ou cor.
- Nada abaixo de 12 px. Caixa-alta só em rótulos curtos, com `tracking` ≤ 0,24 em.
- Tokens: `--font-display` e `--font-sans` apontam para a mesma família (`--font-manrope`), em `globals.css`.

## Histórico
Antes: Cormorant Garamond (títulos) + Jost (texto). Trocadas por uma família única, mais atual.
