import { clerkMiddleware } from '@clerk/nextjs/server';

// Auth is enforced directly inside server API handlers (/api/analyze, /api/chat,
// /api/plugins/execute) via `await auth()` so protected endpoints never depend on
// path matching alone, while local-first UI routes remain browsable in Guest mode.
export default clerkMiddleware();

export const config = {
  matcher: [
    // Skip Next.js internals, manifest, service worker, and all static files
    '/((?!_next|manifest\\.json|sw\\.js|workbox-.*\\.js|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|json)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};
