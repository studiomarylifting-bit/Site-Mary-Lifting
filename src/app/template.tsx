/** Transição entre páginas: cada rota abre com um fade curto (só CSS; some com "reduzir movimento"). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
