import { getToken } from 'next-auth/jwt';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { findRouteRule, isRole } from '@/utils/permissions';

// Public paths ที่ไม่ต้องการ authentication
const PUBLIC_PATHS = ['/login', '/callback', '/api/auth'];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 1. ตรวจสอบว่าเป็น public path หรือไม่
  const isPublicPath = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  if (isPublicPath) return NextResponse.next();

  // 2. ดึง ac_tk cookie ที่ backend set ไว้
  const acToken = request.cookies.get('ac_tk')?.value;

  // 3. ดึง next-auth JWT เพื่อตรวจสถานะการเข้าสู่ระบบ (backendToken / refreshToken)
  const jwtSession = await getToken({
    req: request,
    secret: process.env.NEXTAUTH_SECRET,
  });
  const backendToken = jwtSession?.backendToken as string | undefined;
  const refreshToken = jwtSession?.refreshToken as string | undefined;

  // 4. ถ้าไม่มีทั้ง ac_tk, backendToken และ refreshToken → บังคับ login ใหม่
  if (!acToken && !backendToken && !refreshToken) {
    const loginUrl = new URL('/login', request.nextUrl.origin);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // 5. หน้าแรก → ไปหน้ารายวิชา
  if (pathname === '/') {
    return NextResponse.redirect(new URL('/course', request.nextUrl.origin));
  }

  // 6. ตรวจสิทธิ์ตาม role ก่อน render (กันการพิมพ์ URL เข้าหน้าที่ไม่มีสิทธิ์)
  const rule = findRouteRule(pathname);
  const role = jwtSession?.role;
  if (rule && isRole(role) && !rule.roles.includes(role)) {
    return NextResponse.redirect(
      new URL(rule.fallback(pathname), request.nextUrl.origin),
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2)).*)',
  ],
};
