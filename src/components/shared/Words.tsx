/** Palavras que entram em cascata (CSS: .words .w). O texto segue contínuo para leitores de tela e para a busca. */
export function Words({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className={`words ${className}`.trim()}>
      {words.map((w, i) => (
        <span key={`${w}-${i}`}>
          <span className="w" style={{ ["--i" as string]: i }}>{w}</span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}
