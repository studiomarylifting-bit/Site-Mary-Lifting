/** Resposta imediata ao toque: enquanto a próxima página carrega no servidor, mostra o esqueleto dela. */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-12 md:px-10" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando…</span>
      <div className="skeleton h-5 w-32" />
      <div className="skeleton mt-6 h-12 w-3/4 max-w-xl" />
      <div className="skeleton mt-4 h-5 w-2/3 max-w-lg" />
      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="skeleton h-48" />
        <div className="skeleton h-48" />
        <div className="skeleton hidden h-48 sm:block" />
      </div>
    </div>
  );
}
