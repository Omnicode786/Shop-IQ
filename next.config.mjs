/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Bound build concurrency for small CI runners.
    cpus: 2,
    serverActions: {
      bodySizeLimit: "12mb"
    }
  }
};

export default nextConfig;
