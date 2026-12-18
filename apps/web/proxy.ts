import { auth } from "@/auth"
import { NextResponse } from "next/server"

export default auth((req) => {
  const respond = (response: NextResponse): NextResponse => {
    if (process.env.APP_ENV === 'staging') {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
    }
    return response
  }
  const isLoggedIn = !!req.auth
  const { pathname } = req.nextUrl

  const publicRoutes = [
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/support',
    '/privacy',
    '/terms',
    '/api/auth',
    '/api/backend',
    '/api/health',
    '/api/metrics',
    '/favicon.ico',
    '/_next',
    '/api/trpc',
  ]

  const isPublicRoute = publicRoutes.some(route => pathname.startsWith(route))

  if (isPublicRoute) {
    return respond(NextResponse.next())
  }

  if (req.auth?.user.emailVerificationRequired && !req.auth.user.isEmailVerified) {
    return respond(NextResponse.redirect(new URL('/verify-email', req.url)))
  }

  if (!isLoggedIn) {
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('callbackUrl', pathname)
    return respond(NextResponse.redirect(loginUrl))
  }

  if (isLoggedIn && (pathname === '/login' || pathname === '/register')) {
    return respond(NextResponse.redirect(new URL('/dashboard', req.url)))
  }

  return respond(NextResponse.next())
})

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
