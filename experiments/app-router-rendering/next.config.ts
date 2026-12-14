import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // create-next-app wrote the two flags above. turbopack.root is added so the
  // parent publication lockfile is not selected as this fixture's workspace root.
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
