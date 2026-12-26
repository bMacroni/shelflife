/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  // Grocery pictures rarely change: let phones keep them for 30 days instead of asking again on every visit.
  async headers() {
    return [{ source: "/food/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }] }];
  },
  // The connector's OAuth details live at the addresses MCP clients look for (docs/mcp.md).
  async rewrites() {
    return [
      { source: "/.well-known/oauth-authorization-server", destination: "/api/oauth/metadata/server" },
      { source: "/.well-known/oauth-authorization-server/:path*", destination: "/api/oauth/metadata/server" },
      { source: "/.well-known/openid-configuration", destination: "/api/oauth/metadata/server" },
      { source: "/.well-known/oauth-protected-resource", destination: "/api/oauth/metadata/resource" },
      { source: "/.well-known/oauth-protected-resource/:path*", destination: "/api/oauth/metadata/resource" },
    ];
  },
  experimental: {
    // Keep pages the phone already opened for 30 seconds, so going back to a tab is instant.
    // Changes still show: saving anything clears this, the List tab's live connection catches up the
    // moment it opens, and the Week tab checks for the other phone's changes as soon as it shows.
    staleTimes: { dynamic: 30, static: 180 },
    // Receipt photos are shrunk on the phone to about 1 MB each, and a long receipt can take three.
    serverActions: { bodySizeLimit: "4mb" },
  },
};
export default nextConfig;
