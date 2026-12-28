import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withSentryConfig } from '@sentry/nextjs'
import bundleAnalyzer from '@next/bundle-analyzer'
import type { NextConfig } from 'next'

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
})

const workspaceRoot = path.dirname(fileURLToPath(import.meta.url))

function getSupabaseImagePattern() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!supabaseUrl) return null
  try {
    const { protocol, hostname } = new URL(supabaseUrl)
    return {
      protocol: protocol.replace(':', '') as 'http' | 'https',
      hostname,
      pathname: '/storage/v1/object/public/**',
    }
  } catch {
    return null
  }
}

const remotePatterns = [
  getSupabaseImagePattern(),
  { protocol: 'https' as const, hostname: 'avatars.githubusercontent.com', pathname: '/**' },
  { protocol: 'https' as const, hostname: 'lh3.googleusercontent.com', pathname: '/**' },
].filter(
  (
    pattern
  ): pattern is
    | NonNullable<ReturnType<typeof getSupabaseImagePattern>>
    | { protocol: 'https'; hostname: string; pathname: string } => Boolean(pattern)
)

const nextConfig: NextConfig = {
  outputFileTracingRoot: workspaceRoot,
  allowedDevOrigins: ['127.0.0.1'],
  experimental: {
    optimizePackageImports: ['@supabase/supabase-js', '@supabase/ssr'],
  },
  images: {
    remotePatterns,
  },
  // Попередні адреси екранів, які перенесено в розділи застосунку.
  redirects: async () =>
    [
      ['song-core', 'library'],
      ['song-view', 'library'],
      ['song-import', 'library/import'],
      ['setlists', 'setlists'],
      ['stage', 'stage'],
    ].map(([from, to]) => ({
      source: `/dev/${from}`,
      destination: `/${to}`,
      permanent: false,
    })),
}

const sentryWrappedConfig = withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: 'homstudio',

  project: 'javascript-nextjs',

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Uncomment to route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  // tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
})

export default withBundleAnalyzer(sentryWrappedConfig)
