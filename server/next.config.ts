import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // pdfkit reads its own data files from disk, so it must not be bundled.
  serverExternalPackages: ["pdfkit", "nodemailer"],
  turbopack: {
    root: path.resolve(process.cwd(), ".."),
  },
};

export default nextConfig;
