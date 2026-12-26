import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // pdfkit reads its own data files from disk, so it must not be bundled.
    serverExternalPackages: ["pdfkit", "nodemailer"],
  // Only the browser-to-server upload route is opened to the client site, and only to that one origin.
  async headers() {
    const origin = process.env.CLIENT_ORIGIN;
    if (!origin) return [];
    return [
      {
        source: "/api/studies/:id/files",
        headers: [
          { key: "Access-Control-Allow-Origin", value: origin },
          { key: "Access-Control-Allow-Methods", value: "POST, OPTIONS" },
          {
            key: "Access-Control-Allow-Headers",
            value: "authorization, content-type, x-file-name",
          },
          { key: "Access-Control-Max-Age", value: "600" },
          { key: "Vary", value: "Origin" },
        ],
      },
    ];
  },
  turbopack: {
    root: path.resolve(process.cwd(), ".."),
  },
};

export default nextConfig;
