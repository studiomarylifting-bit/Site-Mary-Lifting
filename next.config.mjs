const isDev = process.env.NODE_ENV !== "production";

// CSP: Next.js injeta scripts inline; um CSP com nonce exigiria renderização
// dinâmica em todas as páginas. Decisão: 'unsafe-inline' em script/style,
// restringindo todo o resto (ver docs/SECURITY.md).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://elfsightcdn.com https://*.elfsight.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co https://res.cloudinary.com https://*.googleusercontent.com https://*.elfsight.com https://*.elfsightcdn.com",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.elfsight.com https://*.elfsightcdn.com${isDev ? " ws:" : ""}`,
  "frame-src https://www.google.com https://maps.google.com https://*.elfsight.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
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
      // Áreas autenticadas e APIs: nunca ficam em cache de navegador, proxy ou CDN.
      ...["/admin/:path*", "/conta/:path*", "/api/:path*", "/auth/:path*", "/entrar", "/cadastro", "/recuperar-senha", "/redefinir-senha"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
      })),
    ];
  },
};

export default nextConfig;
