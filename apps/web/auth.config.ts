import type { NextAuthConfig } from "next-auth"
import { canPendingVerificationAccess, isEmailVerificationPending } from "@/lib/auth-eligibility"

export const authConfig = {
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'your-super-secret-key-change-in-production-min-32-chars',
  trustHost: true,
  pages: {
    signIn: '/login',
    signOut: '/login',
    error: '/login',
  },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user
      const role = (auth?.user as any)?.role
      const isOnLoginPage = nextUrl.pathname.startsWith('/login')
      const isOnRegisterPage = nextUrl.pathname.startsWith('/register')
      const isOnRecoveryPage =
        nextUrl.pathname.startsWith('/forgot-password') ||
        nextUrl.pathname.startsWith('/reset-password')
      const isOnVerificationPage = nextUrl.pathname.startsWith('/verify-email')
      const isPublicPage =
        nextUrl.pathname.startsWith('/privacy') ||
        nextUrl.pathname.startsWith('/terms') ||
        nextUrl.pathname.startsWith('/docs') ||
        nextUrl.pathname.startsWith('/support') ||
        nextUrl.pathname.startsWith('/api/backend/') ||
        nextUrl.pathname === '/api/health'
      const isOnBackoffice = nextUrl.pathname.startsWith('/backoffice')
      const pendingVerification = Boolean(isLoggedIn && isEmailVerificationPending(auth?.user))
      const pendingAllowed = canPendingVerificationAccess(nextUrl.pathname)

      if (pendingVerification && !pendingAllowed) {
        return Response.redirect(new URL('/verify-email', nextUrl))
      }
      
      if (isOnLoginPage || isOnRegisterPage) {
        if (isLoggedIn) {
          const target = role === 'ROOT' ? '/backoffice' : '/forge'
          return Response.redirect(new URL(target, nextUrl))
        }
        return true
      }

      if (isOnVerificationPage) {
        return true
      }

      if (isOnRecoveryPage) {
        if (isLoggedIn && !pendingVerification) {
          return Response.redirect(new URL('/forge', nextUrl))
        }
        return true
      }

      if (isPublicPage) {
        return true
      }
      
      if (!isLoggedIn) {
        return false
      }

      if (isOnBackoffice && role !== 'ROOT') {
        return Response.redirect(new URL('/forge', nextUrl))
      }

      return true
    },
  },
  providers: [], // Será preenchido em auth.ts
} satisfies NextAuthConfig
