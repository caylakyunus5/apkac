import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["sharp", "yauzl", "yazl", "@huggingface/hub"],
  // Folders inside an APK's web app keep their trailing slash, or their relative links would break.
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
