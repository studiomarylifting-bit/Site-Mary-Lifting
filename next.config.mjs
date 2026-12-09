const isDev = process.env.NODE_ENV !== "production";

// CSP: Next.js injeta scripts inline; um CSP com nonce exigiria renderização
// dinâmica em todas as páginas. Decisão: 'unsafe-inline' em script/style,
// restringindo todo o resto (ver docs/SECURITY.md).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https://*.supabase.co https://res.cloudinary.com https://*.googleusercontent.com",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co${isDev ? " ws:" : ""}`,
  "frame-src 'self' https://www.google.com https://maps.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/**
 * CSP só do documento isolado do widget de avaliações (public/widgets/elfsight-reviews.html), aberto num
 * iframe sandbox sem allow-same-origin. É o ÚNICO lugar que libera domínios da Elfsight: as demais páginas
 * (inclusive /avaliacoes) seguem com a CSP estrita acima. Começa com os domínios que a Elfsight documenta
 * (https://help.elfsight.com/article/1581) e deve ser restringido a hosts exatos depois de testar com o widget real.
 * Sem Google Fonts: se o widget pedir fonte do Google, mude a tipografia dele no editor da Elfsight.
 */
const widgetCsp = [
  "default-src 'none'",
  "script-src 'self' https://elfsightcdn.com https://*.elfsightcdn.com https://*.elfsight.com",
  "style-src 'unsafe-inline' https://*.elfsightcdn.com",
  "connect-src https://*.elfsight.com https://*.elfsightcdn.com",
  "img-src data: blob: https://*.googleusercontent.com https://*.elfsight.com https://*.elfsightcdn.com",
  "font-src data:",
  "frame-ancestors 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

// Imagens do Supabase Storage (bucket público site-media): libera só o host do
// projeto e só esse bucket. Reinicie o servidor se mudar NEXT_PUBLIC_SUPABASE_URL.
const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Envio de imagens pelo painel admin (limite de 4 MB por arquivo é validado na ação).
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      ...(supabaseHost
        ? [
            {
              protocol: "https",
              hostname: supabaseHost,
              pathname: "/storage/v1/object/public/site-media/**",
            },
          ]
        : []),
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/izm2j4iu/image/upload/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          // Isola a janela de outras origens (sem popups cruzados) e bloqueia políticas legadas de Flash/PDF.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
        ],
      },
      // Documento isolado do widget: vem DEPOIS da regra geral para sobrescrever CSP e X-Frame-Options
      // (se duas regras definem o mesmo cabeçalho, a última vence). Só pode ser embutido por páginas do próprio site.
      {
        source: "/widgets/elfsight-reviews.html",
        headers: [
          { key: "Content-Security-Policy", value: widgetCsp },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      // Áreas autenticadas e APIs: nunca ficam em cache de navegador, proxy ou CDN.
      ...["/admin/:path*", "/conta/:path*", "/api/:path*", "/auth/:path*", "/entrar", "/cadastro", "/recuperar-senha", "/redefinir-senha"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
      })),
    ];
  },
};

export default nextConfig;
