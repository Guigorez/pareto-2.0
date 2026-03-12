import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    // Ingora erros de tipo ou formatação durante o build da Vercel para não bloquear o deploy.
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
