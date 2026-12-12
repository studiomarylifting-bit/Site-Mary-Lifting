import Image from "next/image";

export interface BrandImages {
  light: string;
  dark: string;
}

/** Flor da marca ao lado do nome. Duas versões (clara/escura) trocadas por CSS conforme o tema. */
export function BrandMark({ brand, className = "h-8 w-[1.35rem] md:h-9 md:w-6" }: { brand: BrandImages; className?: string }) {
  // Sem logo cadastrada no painel: não mostra nada (o nome do Studio ao lado já identifica).
  if (!brand.light && !brand.dark) return null;
  const light = brand.light || brand.dark;
  const dark = brand.dark || brand.light;
  return (
    <span aria-hidden className={`relative inline-block shrink-0 ${className}`}>
      <Image src={light} alt="" width={171} height={256} priority className="brand-light h-full w-full object-contain" />
      <Image src={dark} alt="" width={171} height={256} priority className="brand-dark h-full w-full object-contain" />
    </span>
  );
}
