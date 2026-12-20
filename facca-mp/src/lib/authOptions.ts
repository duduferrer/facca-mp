import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { devLoginAuthorize, isDevLoginEnabled } from "@/lib/devLogin";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { db } from "@/lib/prisma";
import { Adapter } from "next-auth/adapters";
import { Role } from "@prisma/client";
import { getUserBalance } from "@/app/utils/db/getUserBalance";
import { audit } from "@/lib/audit";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(db) as Adapter,
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    }),
    // Login de teste sem Google: nunca aparece em produção (ver devLogin.ts)
    ...(isDevLoginEnabled()
      ? [
          CredentialsProvider({
            id: "dev-login",
            name: "Login de teste",
            credentials: {
              role: { label: "Entrar como (usuario ou gerente)", type: "text" },
              password: { label: "Senha de teste", type: "password" },
            },
            authorize: (credentials) => devLoginAuthorize(credentials),
          }),
        ]
      : []),
  ],
  session: {
    strategy: "jwt", // Usa JWT para sessões
    maxAge: 60 * 60 * 24 * 7, // 7 dias
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role as Role; // Adiciona a role no token
        token.member = user.member;
        token.balance = user.balance;
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.member = token.member as boolean;
        session.user.balance = await getUserBalance(token.id);
      }
      return session;
    },
  },
  events: {
    async signIn({ user, isNewUser }) {
      const who = { id: user.id, name: user.name ?? user.email ?? null };
      await audit({
        action: isNewUser ? "conta.criar" : "login",
        actor: who,
        target: { type: "usuario", ...who },
      });
    },
    async signOut({ token }) {
      const id = token?.id as string | undefined;
      if (id) await audit({ action: "logout", actor: { id }, target: { type: "usuario", id } });
    },
  },
  secret: process.env.NEXTAUTH_SECRET, // Assina o JWT
  jwt: {
    secret: process.env.JWT_SECRET, // Valida o JWT
  },
};
