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
      { source: "/vendas/inventario", destination: "/operacoes/inventario", permanent: false },
      { source: "/vendas/inventario/:path*", destination: "/operacoes/inventario/:path*", permanent: false },
      { source: "/vendas/lisalog", destination: "/operacoes/lisalog", permanent: false },
      { source: "/vendas/assistencia", destination: "/operacoes/assistencia", permanent: false },
      { source: "/vendas/assistencia/:path*", destination: "/operacoes/assistencia/:path*", permanent: false },
    ]
  },
  turbopack: {},
};

module.exports = nextConfig;
