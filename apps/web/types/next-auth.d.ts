import { DefaultSession } from "next-auth"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      tenantId: string
      role: string
      isEmailVerified: boolean
      emailVerificationRequired: boolean
    } & DefaultSession["user"]
    accessToken: string
  }

  interface User {
    id: string
    email: string
    name: string
    tenantId: string
    role: string
    isEmailVerified: boolean
    emailVerificationRequired: boolean
    accessToken: string
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string
    tenantId: string
    role: string
    isEmailVerified: boolean
    emailVerificationRequired: boolean
    accessToken: string
  }
}
