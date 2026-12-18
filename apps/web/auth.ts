import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { authConfig } from "./auth.config"
import { z } from "zod"
import { getApiBaseUrl } from "@/lib/env"

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

class AuthenticationServiceUnavailable extends CredentialsSignin {
  code = "service-unavailable"
}

class EmailVerificationRequired extends CredentialsSignin {
  code = "email-not-verified"
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  secret:
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.NEXTAUTH_SECRET_KEY ||
    'your-super-secret-key-change-in-production-min-32-chars',
  trustHost: true,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      authorize: async (credentials) => {
        const parsedCredentials = loginSchema.safeParse(credentials)

        if (!parsedCredentials.success) {
          return null
        }

        const { email, password } = parsedCredentials.data

        try {
          const apiBaseUrl = getApiBaseUrl();
          // Chama o backend NestJS
          const res = await fetch(`${apiBaseUrl}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          })

          const contentType = res.headers.get('content-type') || ''
          const isJsonResponse = contentType.includes('application/json')
          const rawBody = await res.text()
          let data: any = null
          try {
            data = isJsonResponse ? JSON.parse(rawBody) : null
          } catch {
            data = null
          }

          if (res.status === 401) {
            return null
          }

          if (res.status === 403 && data?.error?.message === 'Email verification required') {
            throw new EmailVerificationRequired()
          }

          if (!res.ok) {
            console.error('[NextAuth] Login backend response error:', res.status, data || rawBody);
            throw new AuthenticationServiceUnavailable()
          }

          if (!data?.user || !data?.access_token) {
            console.error('[NextAuth] Login backend returned an unexpected response')
            throw new AuthenticationServiceUnavailable()
          }

          // Return user data + JWT token from backend
          return {
            id: data.user.id,
            email: data.user.email,
            name: data.user.name,
            tenantId: data.user.tenantId,
            role: data.user.role,
            isEmailVerified: Boolean(data.user.emailVerified),
            emailVerificationRequired: Boolean(data.user.emailVerificationRequired),
            accessToken: data.access_token, // Store the JWT from backend
          }
        } catch (error) {
          if (error instanceof CredentialsSignin) {
            throw error
          }
          console.error('[NextAuth] Auth connection error:', error)
          throw new AuthenticationServiceUnavailable()
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.tenantId = user.tenantId
        token.role = user.role
        token.isEmailVerified = user.isEmailVerified
        token.emailVerificationRequired = user.emailVerificationRequired
        token.accessToken = user.accessToken // Store JWT in token
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        session.user.tenantId = token.tenantId as string
        session.user.role = token.role as string
        session.user.isEmailVerified = Boolean(token.isEmailVerified)
        session.user.emailVerificationRequired = Boolean(token.emailVerificationRequired)
      }
      // Add accessToken to session so it's available client-side
      session.accessToken = token.accessToken as string
      return session
    },
  },
  session: {
    strategy: 'jwt',
    maxAge: 8 * 60 * 60, // 8 hours
  },
  pages: {
    signIn: '/login',
  },
})
