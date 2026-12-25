"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type { AdminAccess } from "@/lib/admin-access";
import { clearClientAdminState, fetchAdminSession } from "@/lib/admin-auth";
import { ADMIN_SESSION_EXPIRED_EVENT } from "@/lib/admin-fetch";
import type { AdminSessionMode } from "@/lib/admin-session";
import { THEME_PREVIEW_PARAM } from "@/components/themes/season-schedules";

interface AdminAuthState {
  isAdmin: boolean;
  loading: boolean;
  authError: boolean;
  sessionExpired: boolean;
  user: { email?: string } | null;
  access: AdminAccess | null;
  sessionMode: AdminSessionMode | null;
  refreshSession: () => void;
}

const AdminAuthContext = createContext<AdminAuthState>({
  isAdmin: false,
  loading: true,
  authError: false,
  sessionExpired: false,
  user: null,
  access: null,
  sessionMode: null,
  refreshSession: () => {},
});

/**
 * 앱 전체에서 관리자 인증 상태를 공유하는 Provider.
 * - 공개 페이지의 비관리자(99%+)는 localStorage 게이트에서 즉시 종료해 네트워크 호출을 하지 않는다.
 * - /admin 경로(로그인 페이지 제외)에서는 신규 기기 로그인 직후에도 세션 쿠키를 서버에 확인한다.
 */
const subscribeNoop = () => () => {};

function readAdminFlag(): boolean {
  try {
    return localStorage.getItem("born2smile-admin") === "1";
  } catch {
    return false;
  }
}

function hasThemePreviewParam(): boolean {
  try {
    return new URLSearchParams(window.location.search).has(THEME_PREVIEW_PARAM);
  } catch {
    return false;
  }
}

function isProtectedAdminPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return (pathname === "/admin" || pathname.startsWith("/admin/")) && pathname !== "/admin/login";
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const hasFlag = useSyncExternalStore(subscribeNoop, readAdminFlag, () => false);
  const hasPreviewQuery = useSyncExternalStore(subscribeNoop, hasThemePreviewParam, () => false);
  const hydrated = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const needsVerification = hasFlag || hasPreviewQuery || isProtectedAdminPath(pathname);

  const [verifiedIsAdmin, setVerifiedIsAdmin] = useState<boolean | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [user, setUser] = useState<{ email?: string } | null>(null);
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [sessionMode, setSessionMode] = useState<AdminSessionMode | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const verifiedOnceRef = useRef(false);

  const refreshSession = useCallback(() => {
    verifiedOnceRef.current = false;
    setAuthLoading(true);
    setAuthError(false);
    setRetryCount((count) => count + 1);
  }, []);

  useEffect(() => {
    function handleSessionExpired() {
      setSessionExpired(true);
      clearClientAdminState();
    }
    window.addEventListener(ADMIN_SESSION_EXPIRED_EVENT, handleSessionExpired);
    return () => window.removeEventListener(ADMIN_SESSION_EXPIRED_EVENT, handleSessionExpired);
  }, []);

  useEffect(() => {
    if (!needsVerification) return;
    if (verifiedOnceRef.current && retryCount === 0) return;

    let cancelled = false;

    (async () => {
      const result = await fetchAdminSession();
      if (cancelled) return;

      if (result.status === "authenticated") {
        verifiedOnceRef.current = true;
        setUser({ email: result.email });
        setAccess(result.access);
        setSessionMode(result.sessionMode);
        setVerifiedIsAdmin(result.access.isOwner);
        setAuthError(false);
        setSessionExpired(false);
        try {
          if (result.access.isOwner) {
            localStorage.setItem("born2smile-admin", "1");
          } else {
            localStorage.removeItem("born2smile-admin");
          }
        } catch {
          // ignore storage failures
        }
      } else if (result.status === "unauthenticated") {
        verifiedOnceRef.current = false;
        setUser(null);
        setAccess(null);
        setSessionMode(null);
        setVerifiedIsAdmin(false);
        setAuthError(false);
        clearClientAdminState();
      } else {
        setAuthError(true);
      }
      setAuthLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [needsVerification, retryCount]);

  const isAdmin = verifiedIsAdmin ?? hasFlag;
  const loading = hydrated ? (needsVerification ? authLoading : false) : true;

  return (
    <AdminAuthContext value={{ isAdmin, loading, authError, sessionExpired, user, access, sessionMode, refreshSession }}>
      {children}
    </AdminAuthContext>
  );
}

/** 관리자 여부만 필요한 컴포넌트용 (InlineBlogEditButton 등) */
export function useAdminAuth(): boolean {
  return useContext(AdminAuthContext).isAdmin;
}

/** 전체 인증 상태가 필요한 컴포넌트용 */
export function useAdminAuthState(): AdminAuthState {
  return useContext(AdminAuthContext);
}
