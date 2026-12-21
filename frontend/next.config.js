const isTauriBuild = process.env.TAURI_BUILD === "1";
const isProduction = process.env.NODE_ENV === "production";

// Next inlines these values into all HTTP, upload and realtime clients.
function desktopApiUrl() {
  const raw = process.env.PARETO_DESKTOP_API_URL?.trim()
    || process.env.NEXT_PUBLIC_API_URL?.trim()
    || "http://127.0.0.1:8788/api/v1";
  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error("Use uma URL HTTP(S) da API sem credenciais, parâmetros ou fragmentos.");
  }
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.endsWith("/api/v1") ? path : path + (path.endsWith("/api") ? "/v1" : "/api/v1");
  return url.href;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.PARETO_PREVIEW_DIST_DIR || ".next",
  env: {
    NEXT_PUBLIC_TAURI_BUILD: isTauriBuild ? "1" : "0",
    ...(isTauriBuild ? { NEXT_PUBLIC_API_URL: desktopApiUrl() } : {}),
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "radix-ui", "date-fns", "recharts"],
  },
  ...(isProduction
    ? {
        compiler: {
          removeConsole: {
            exclude: ["error", "warn"],
          },
        },
      }
    : {}),
  ...(isTauriBuild
    ? {
        output: "export",
        trailingSlash: true,
        images: {
          unoptimized: true,
          formats: ["image/avif", "image/webp"],
        },
      }
    : {
        images: {
          formats: ["image/avif", "image/webp"],
          remotePatterns: [
            {
              protocol: "https",
              hostname: "**",
            },
            {
              protocol: "http",
              hostname: "**",
            },
          ],
        },
        async redirects() {
          return [
            // The mobile entry point mirrors the Aurora workspace. Desktop
            // browsers keep the default /vendas landing in app/page.tsx.
            {
              source: "/",
              has: [{ type: "header", key: "user-agent", value: ".*(?:Mobile|iPhone|iPod|Windows Phone).*" }],
              destination: "/home",
              permanent: false,
            },
            { source: "/vendas/inventario", destination: "/operacoes/inventario", permanent: false },
            { source: "/vendas/inventario/:path*", destination: "/operacoes/inventario/:path*", permanent: false },
            { source: "/vendas/lisalog", destination: "/operacoes/lisalog", permanent: false },
          ];
        },
        async rewrites() {
          const rawApi = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
          const backendBase = rawApi.replace(/\/api\/v1\/?$/, "").replace(/\/+$/, "");
          return [
            {
              source: "/uploads/:path*",
              destination: `${backendBase}/uploads/:path*`,
            },
          ];
        },
      }),
  turbopack: isTauriBuild
    ? {
        resolveAlias: {
          "@clerk/nextjs": "./src/lib/clerk-desktop.tsx",
        },
      }
    : {},
  ...(isTauriBuild
    ? {
        webpack(config) {
          config.resolve = config.resolve || {};
          config.resolve.alias = {
            ...(config.resolve.alias || {}),
            "@clerk/nextjs": require.resolve("./src/lib/clerk-desktop.tsx"),
          };
          return config;
        },
      }
    : {}),
};

module.exports = nextConfig;
