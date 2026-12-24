/** Public routes, used by the sitemap. */
export const PUBLIC_ROUTES = ["/", "/learn", "/playground", "/journey", "/protocols", "/math-lab", "/security-lab", "/practice", "/advanced", "/research", "/notebook", "/resources", "/progress", "/glossary"] as const;

/** Canonical origin. Vercel sets VERCEL_PROJECT_PRODUCTION_URL at build time; local builds fall back to localhost. */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";
