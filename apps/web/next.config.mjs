// @ts-check

import createBundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = createBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
  openAnalyzer: false,
});

const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  transpilePackages: ['@flowforge/ui', '@flowforge/api'],
  devIndicators: {
    position: 'bottom-right',
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  async redirects() {
    return [
      {
        source: '/dashboard',
        destination: '/forge',
        permanent: false,
      },
      {
        source: '/admin/tenants',
        destination: '/backoffice/tenants',
        permanent: false,
      },
      {
        source: '/admin/models',
        destination: '/backoffice/configuration',
        permanent: false,
      },
      {
        source: '/admin/credentials',
        destination: '/backoffice/configuration',
        permanent: false,
      },
      {
        source: '/admin/agents',
        destination: '/forge/agents/marketplace',
        permanent: false,
      },
      {
        source: '/admin/knowledge',
        destination: '/forge/agents/knowledge',
        permanent: false,
      },
      {
        source: '/admin/analytics',
        destination: '/backoffice',
        permanent: false,
      },
      {
        source: '/admin/clients',
        destination: '/forge/admin/branding',
        permanent: false,
      },
      {
        source: '/admin',
        destination: '/backoffice',
        permanent: false,
      },
      {
        source: '/crm/:path*',
        destination: '/forge/crm/:path*',
        permanent: false,
      },
      {
        source: '/inbox',
        destination: '/forge/inbox',
        permanent: false,
      },
      {
        source: '/agents/:path*',
        destination: '/forge/agents/:path*',
        permanent: false,
      },
      {
        source: '/settings/:path*',
        destination: '/forge/admin/:path*',
        permanent: false,
      },
    ];
  },
};

export default withBundleAnalyzer(nextConfig);
