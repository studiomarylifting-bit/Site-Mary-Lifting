# Efeitos de movimento

- **Hover horizontal dos botões** (`.sweep` em `globals.css`): a cor entra pela esquerda e sai pela direita. A cor vem de `--sweep` (`sweep-nude`, `sweep-soft`, etc.; para um caso pontual use `[--sweep:var(--color-x)]`). Só age em dispositivos com mouse (`@media (hover: hover)`).
- **Revelação ao rolar** (`ScrollEffects.tsx`): blocos abaixo da primeira tela sobem e aparecem ao se aproximar, com atraso escalonado nas grades/listas. Não se aplica a `/admin` e `/conta`. Sem JavaScript ou com "reduzir movimento" a página aparece normal.
- **Névoa no pé da tela** (`.bottom-blur`): desfoque leve (5px) com a cor do próprio fundo do tema, sem bloquear cliques. A opacidade cai a zero ao chegar no fim da página, para não borrar o rodapé. Ajuste altura/desfoque em `globals.css`.
