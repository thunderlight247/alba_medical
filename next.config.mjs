/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "cdn.sanity.io" }],
  },
  async redirects() {
    return [
      {
        // Duplicate post (truncated slug) deleted from Sanity; send traffic to the original article
        source: "/blog/is-it-really-malaria-and-typhoid-breaking-d",
        destination: "/blog/is-it-really-malaria-and-typhoid-breaking-down-the-double-diagnosis-in-northern-ghana",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
