/** Faixa rolante de palavras (CSS puro). Duas cópias do trilho: a segunda é decorativa (aria-hidden). */
export function Marquee({ items, label }: { items: string[]; label: string }) {
  if (items.length === 0) return null;
  const track = (hidden: boolean) => (
    <ul aria-hidden={hidden || undefined} className="marquee__track font-display text-2xl font-medium text-espresso/80 md:text-4xl">
      {items.map((it, i) => (
        <li key={`${it}-${i}`} className="flex items-center gap-10 whitespace-nowrap">
          {it}
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-rose" />
        </li>
      ))}
    </ul>
  );
  return (
    <div role="group" aria-label={label} className="marquee">
      {track(false)}
      {track(true)}
    </div>
  );
}
