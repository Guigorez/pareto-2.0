/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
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
      // Keep the unfinished Home hidden until it is ready to be enabled.
      { source: "/home", destination: "/vendas", permanent: false },
      { source: "/vendas/inventario", destination: "/operacoes/inventario", permanent: false },
      { source: "/vendas/inventario/:path*", destination: "/operacoes/inventario/:path*", permanent: false },
      { source: "/vendas/lisalog", destination: "/operacoes/lisalog", permanent: false },
      { source: "/vendas/assistencia", destination: "/operacoes/assistencia", permanent: false },
      { source: "/vendas/assistencia/:path*", destination: "/operacoes/assistencia/:path*", permanent: false },
    ]
  },
  async rewrites() {
    const rawApi = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
    const backendBase = rawApi.replace("/api/v1", "").replace(/\/+$/, "");
    return [
      {
        source: "/uploads/:path*",
        destination: `${backendBase}/uploads/:path*`,
      },
    ];
  },
  turbopack: {},
};

module.exports = nextConfig;
