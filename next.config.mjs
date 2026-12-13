/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  experimental: {
    // Keep pages the phone already opened for 30 seconds, so going back to a tab is instant.
    // Changes still show: saving anything clears this, the List tab's live connection catches up the
    // moment it opens, and the Week tab checks for the other phone's changes as soon as it shows.
    staleTimes: { dynamic: 30, static: 180 },
  },
};
export default nextConfig;
