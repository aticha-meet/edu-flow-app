import NextAuth, { DefaultSession } from 'next-auth';
import { JWT } from 'next-auth/jwt';

declare module 'next-auth' {
  interface Session {
    accessToken?: string;
    refreshToken?: string;
    backendToken?: string;
    expiresAt?: number;
    hasClassroomScope?: boolean;
    googleAuthError?: string;
    user: {
      id?: string;
      role?: 'ADMIN' | 'TEACHER' | 'STUDENT';
    } & DefaultSession['user'];
  }

  interface User {
    id?: string;
    role?: 'ADMIN' | 'TEACHER' | 'STUDENT';
    accessToken?: string;
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
    userId?: string;
    role?: 'ADMIN' | 'TEACHER' | 'STUDENT';
    accessToken?: string;
    refreshToken?: string;
    backendToken?: string;
    expiresAt?: number;
    hasClassroomScope?: boolean;
    googleAuthError?: string;
  }
}
