const stylexPlugin = require('@stylexswc/nextjs-plugin');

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
  turbopack: {},
};

module.exports = stylexPlugin({
  rootDir: __dirname,
})(nextConfig);
