export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-medium uppercase tracking-[0.28em] text-rose-deep">{children}</p>;
}

/** Cabeçalho padrão das páginas internas. */
export function PageHero({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-b-[2rem] bg-blush/60 md:rounded-b-[3.5rem]">
      <div aria-hidden className="aurora grain"><span /><span /><span /></div>
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-10 sm:pb-14 sm:pt-14 md:px-10 md:pb-20 md:pt-24">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="rise mt-4 max-w-4xl text-4xl sm:text-5xl md:text-6xl lg:text-7xl">{title}</h1>
        <div aria-hidden className="rule-grow mt-6 w-24" />
        {lead && <p className="rise rise-2 mt-6 max-w-2xl text-lg leading-relaxed text-cocoa md:text-xl">{lead}</p>}
        {children && <div className="rise rise-3 mt-8">{children}</div>}
      </div>
    </section>
  );
}

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-7xl px-5 md:px-10 ${className}`}>{children}</div>;
}
