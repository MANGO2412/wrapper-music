import { Navigate, Outlet, useLocation } from "react-router";

import { useAuth } from "@/context/auth-context";

function SessionLoading() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 text-muted-foreground">
      <p role="status">Comprobando sesión…</p>
    </main>
  );
}

export function RequireSession() {
  const { session, isLoading } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (isLoading) return <SessionLoading />;
  if (!session) return <Navigate to="/login" replace state={{ returnTo: pathname + search + hash }} />;
  return <Outlet />;
}

export function SignedOutRoutes({ restoreDestination = false }: { restoreDestination?: boolean }) {
  const { session, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <SessionLoading />;
  if (!session) return <Outlet />;

  const returnTo: unknown = location.state?.returnTo;
  if (restoreDestination && typeof returnTo === "string" && returnTo.startsWith("/")) {
    try {
      const url = new URL(returnTo, window.location.origin);
      const path = url.pathname.toLowerCase().replace(/\/$/, "");
      const guestRoute = ["", "/landing", "/login", "/register", "/confirm-email", "/forgot-password"].includes(path)
        || path.startsWith("/forgot-password/");
      if (url.origin === window.location.origin && !guestRoute) {
        return <Navigate to={{ pathname: url.pathname, search: url.search, hash: url.hash }} replace />;
      }
    } catch {
      // Volver a la pantalla principal si el destino guardado no es válido.
    }
  }
  return <Navigate to="/home" replace />;
}
