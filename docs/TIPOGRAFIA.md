# Tipografia

**Títulos:** Playfair Display — serifa de alto contraste (estilo Didone), a linguagem de marcas de beleza, moda e estética premium.
**Texto e interface:** Montserrat — sans geométrica limpa e moderna (no espírito da Gotham, muito usada em marcas de beleza), ótima leitura em tamanhos pequenos.
Ambas em **fonte variável** (um arquivo por família), subconjunto latino (acentos de pt/es/it), **hospedadas por nós** (`@fontsource-variable/playfair-display` e `@fontsource-variable/montserrat` + `next/font/local`): sem requisição ao Google no build nem no navegador do visitante (LGPD). Nossas fontes não dependem do Google (a CSP libera `fonts.googleapis.com`/`fonts.gstatic.com` apenas para o widget de avaliações).

Para trocar de fonte: só `src/app/layout.tsx` (arquivos) e `--font-display`/`--font-sans` em `globals.css`.

## Escala de tamanhos (controle central)
Definida em `@theme` no `globals.css` e usada pelas classes padrão do Tailwind (`text-xs` … `text-8xl`).
- `text-xs`/`sm`/`base`: fixos (12 / 14 / 16 px). **Nada abaixo de 12 px.**
- `text-lg` em diante: fluidos com `clamp()` (piso no celular, teto em telas largas). Ex.: `text-4xl` vai de 30 a 42 px; `text-7xl` de 42 a 72 px.
- **Não use** tamanhos soltos (`text-[2.6rem]`); escolha um degrau da escala. Para mudar o tamanho do site inteiro, ajuste os tokens.

## Regras
- Títulos (`h1`–`h3`) em Playfair, peso 500, entrelinha 1,1. Corpo em Montserrat 400, rótulos 500.
- Playfair só em títulos e números de destaque; abaixo de 20 px use Montserrat.
- Evite `italic` (a família carregada é a normal); para destaque use peso ou cor.
- Caixa-alta só em rótulos curtos, com `tracking` ≤ 0,24 em.
