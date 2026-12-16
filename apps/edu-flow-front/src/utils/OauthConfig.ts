import NextAuth from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import GithubProvider from 'next-auth/providers/github';
import { PAGE_PATH } from '@/config/pagePath';
import { CALL_ENV } from '@/config/callEnv';

// Set NEXTAUTH_URL dynamically ตาม mode (NextAuth อ่านค่านี้จาก process.env โดยตรง)
if (!process.env.NEXTAUTH_URL) {
  process.env.NEXTAUTH_URL = PAGE_PATH.NEXTAUTH_URL;
}

// Login ปกติใช้เฉพาะ Basic Scopes (openid email profile) เพื่อให้นักเรียนและทุกบัญชีเข้าได้ไม่ถูก Google บล็อก
const BASIC_GOOGLE_SCOPES = 'openid email profile';

// Scopes สำหรับครู/แอดมิน ขอเพิ่มเฉพาะตอนกด "ดึงข้อมูลจาก Classroom" (Incremental Authorization)
export const GOOGLE_CLASSROOM_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/classroom.profile.emails',
].join(' ');

async function refreshGoogleAccessToken(token: any) {
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: (CALL_ENV.GOOGLE_CLIENT_ID as string) ?? '',
        client_secret: (CALL_ENV.GOOGLE_CLIENT_SECRET as string) ?? '',
        grant_type: 'refresh_token',
        refresh_token: token.refreshToken,
      }),
    });

    const refreshed = await res.json();
    if (!res.ok || !refreshed.access_token) {
      throw refreshed;
    }

    return {
      ...token,
      accessToken: refreshed.access_token,
      expiresAt: Date.now() + (refreshed.expires_in ?? 3500) * 1000,
      refreshToken: refreshed.refresh_token ?? token.refreshToken,
      hasClassroomScope:
        typeof refreshed.scope === 'string'
          ? refreshed.scope.includes('classroom.courses.readonly')
          : token.hasClassroomScope,
      googleAuthError: undefined,
    };
  } catch (error) {
    console.error('Failed to refresh Google access token:', error);
    return {
      ...token,
      googleAuthError: 'RefreshAccessTokenError',
    };
  }
}

export const authOptions = {
  trustHost: true,
  providers: [
    GoogleProvider({
      clientId: CALL_ENV.GOOGLE_CLIENT_ID as string,
      clientSecret: CALL_ENV.GOOGLE_CLIENT_SECRET as string,
      authorization: {
        params: {
          prompt: 'select_account',
          scope: BASIC_GOOGLE_SCOPES,
        },
      },
    }),
    GithubProvider({
      clientId: CALL_ENV.GITHUB_ID as string,
      clientSecret: CALL_ENV.GITHUB_SECRET as string,
    }),
  ],
  pages: {
    signIn: '/login',
    error: '/login',
    signOut: '/login',
  },
  callbacks: {
    async jwt({ token, user, account }: any) {
      // 1. Initial sign in (หรือตอนครูอนุญาตสิทธิ์ Classroom เพิ่มเติม)
      if (account && user) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token ?? token.refreshToken;
        token.expiresAt = account.expires_at
          ? account.expires_at * 1000
          : Date.now() + 3500 * 1000;
        token.hasClassroomScope =
          typeof account.scope === 'string' &&
          account.scope.includes('classroom.courses.readonly');
        token.googleAuthError = undefined;

        // Sync with our backend to get role and custom backendToken
        try {
          const res = await fetch(`${PAGE_PATH.API_URL}/auth/google-sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: user.email }),
          });

          if (res.ok) {
            const { data } = await res.json();
            if (data) {
              token.userId = data.id;
              token.role = data.role;
              token.backendToken = data.backendToken;
            }
          } else {
            console.error('Google sync failed:', await res.text());
          }
        } catch (error) {
          console.error('Error syncing with backend:', error);
        }

        return token;
      }

      // 2. ต่ออายุ Google Access Token อัตโนมัติเมื่อใกล้หมดอายุ (เฉพาะกรณีที่มี refreshToken)
      if (
        token.expiresAt &&
        Date.now() >= token.expiresAt - 60_000 &&
        token.refreshToken
      ) {
        return refreshGoogleAccessToken(token);
      }

      return token;
    },

    async session({ session, token }: any) {
      if (token) {
        session.user.id = token.userId;
        session.user.role = token.role;
        session.accessToken = token.accessToken;
        session.refreshToken = token.refreshToken;
        session.backendToken = token.backendToken;
        session.expiresAt = token.expiresAt;
        session.hasClassroomScope = token.hasClassroomScope;
        session.googleAuthError = token.googleAuthError;
      }
      return session;
    },

    async redirect({ url }: any) {
      const nextAuthUrl = PAGE_PATH.NEXTAUTH_URL as string;
      const resolvedUrl = new URL(url, nextAuthUrl);

      if (resolvedUrl.origin === new URL(nextAuthUrl).origin) {
        return resolvedUrl.href;
      }

      if (url.startsWith('/')) {
        const targetBase = PAGE_PATH.NEXTAUTH_URL || nextAuthUrl;
        return `${targetBase}${url}`;
      }

      return `${nextAuthUrl}/login`;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt' as const,
    maxAge: 7 * 24 * 60 * 60,
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
