import type { NextConfig } from 'next';

// GitHub Pages serves this repo at https://mohammedakilkhan57-sys.github.io/yorkinfra-qs/
// Static export (out/) + basePath so assets resolve under /yorkinfra-qs, not domain root.
// basePath only applies to the Pages build (GITHUB_PAGES=true, set by the workflow
// and scripts/build-pages.sh) so local `npm run dev` still serves at http://localhost:3000/
const isPages = process.env.GITHUB_PAGES === 'true';

const nextConfig: NextConfig = {
  output: 'export',
  basePath: isPages ? '/yorkinfra-qs' : '',
  assetPrefix: isPages ? '/yorkinfra-qs/' : '',
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
