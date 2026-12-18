import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for Docker/AWS (App Runner, ECS, EC2).
  output: "standalone",
  poweredByHeader: false,
  devIndicators: false,
  experimental: {
    optimizePackageImports: ["lucide-react"],
    // Default is (CPU cores - 1) static-generation workers (15 on a 16-core
    // box, ~11 in CI/Render containers) — each loads the whole app and can
    // OOM small build machines/low-memory laptops. 4 is plenty for 190 routes.
    cpus: Number(process.env.NEXT_BUILD_CPUS) || 4,
  },
  async headers() {
    const isProd = process.env.NODE_ENV === "production";
    // React's dev-mode debugging needs eval(); never allow it in production.
    const scriptSrc = isProd
      ? "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://www.googletagmanager.com"
      : "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://checkout.razorpay.com https://www.googletagmanager.com";
    const csp = [
      "default-src 'self'",
      // Next.js injects inline flight scripts; Razorpay checkout is framed/served externally.
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://lumberjack-cx.razorpay.com https://www.google-analytics.com",
      "frame-src https://api.razorpay.com https://checkout.razorpay.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      ...(isProd ? ["upgrade-insecure-requests"] : []),
    ].join("; ");
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(), payment=(self)",
          },
          { key: "Content-Security-Policy", value: csp },
          ...(isProd
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains; preload",
                },
              ]
            : []),
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
