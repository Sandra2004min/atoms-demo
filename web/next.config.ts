import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/share/:id",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
          },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
