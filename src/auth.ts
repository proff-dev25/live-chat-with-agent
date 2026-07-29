import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { authConfig } from "./auth.config";
import { prisma } from "./lib/server/prisma";
import bcrypt from "bcrypt";
import {getForAuth} from "./lib/server/db/User"
import { AdapterUser } from "next-auth/adapters";

const baseAdapter = PrismaAdapter(prisma)

const adapter = {
  ...baseAdapter,
  async createUser(user:AdapterUser) {
    if (user.email) {
      const normalizedEmail = user.email.toLowerCase()
      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      })
      if (existingUser) {
        return {
            id: existingUser.id,
            email: existingUser.email||"",
            emailVerified: existingUser.emailVerified,
            name: existingUser.name,
            image: existingUser.image,
            role:existingUser.role
        }
      }
      user.email = normalizedEmail
    }
    if (!baseAdapter.createUser) {
      throw new Error("createUser is not implemented on the adapter");
    }
    const new_user= await baseAdapter.createUser(user)
    if(new_user==null || new_user.id==null) {
      throw new Error("createUser is not implemented on the adapter");
    }
    
    return {
            id: new_user.id,
            email: new_user.email||"",
            emailVerified: new_user.emailVerified,
            name: new_user.name,
            image: new_user.image,
            role:new_user.role
        }
  
    }
}

export const { handlers, auth } = NextAuth({
  ...authConfig,
  adapter,
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
      // Needed so seeded AGENT/ADMIN emails can sign in with Google when a User
      // row already exists. Only links when Google verifies the email.
      allowDangerousEmailAccountLinking: true,
    }),
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        try {
          const email = credentials?.email as string | undefined;
          const password = credentials?.password as string | undefined;

          if (!email || !password) return null;

          const user = await getForAuth(email);
          if (!user || !user.password) return null;

          const isValid = await bcrypt.compare(password, user.password);
          if (!isValid) return null;

          return {
            id: user.id.toString(),
            name: user.name,
            email: user.email,
            role: user.role,
          };
        } catch (err) {
          console.error("Credentials authorize error:", err);
          return null;
        }
      },
    
    })
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;

        // Prefer DB role on sign-in (so seeded AGENT stays AGENT after Google link).
        if (user.id || user.email) {
          const dbUser = await prisma.user.findFirst({
            where: user.id
              ? { id: user.id }
              : { email: String(user.email).toLowerCase() },
            select: { id: true, role: true },
          });
          if (dbUser) {
            token.id = dbUser.id;
            token.role = dbUser.role;
          }
        }
        token.roleCheckedAt = Date.now();
      } else if (token.id) {
        // Refresh role periodically so admin demotions/promotions apply without
        // waiting for a full re-login (JWT otherwise freezes the old role).
        const checkedAt = typeof token.roleCheckedAt === "number" ? token.roleCheckedAt : 0;
        if (Date.now() - checkedAt > 5 * 60 * 1000) {
          const dbUser = await prisma.user.findUnique({
            where: { id: String(token.id) },
            select: { role: true },
          });
          if (dbUser) {
            token.role = dbUser.role;
          }
          token.roleCheckedAt = Date.now();
        }
      }

      return token;
    },
  },
})