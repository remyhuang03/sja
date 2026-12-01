import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
const withNextIntl = createNextIntlPlugin();

const backend = process.env.API_INTERNAL_URL || "http://127.0.0.1:8080";
const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  experimental: {
    // Match the Go multipart limit for two 48 MiB project files and form metadata.
    proxyClientMaxBodySize: 97 * 1024 * 1024,
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};
export default withNextIntl(nextConfig);
