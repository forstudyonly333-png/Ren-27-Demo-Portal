import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep server-only packages out of client bundles
  serverExternalPackages: ["nodemailer", "qrcode"],
};

export default nextConfig;
