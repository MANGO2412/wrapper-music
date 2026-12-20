import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";

import { toast } from "@/components/ui/toast";
import { getAuthErrorMessage, supabaseAuth } from "@/service/auth";
import { AuthContext } from "./auth-context";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(supabaseAuth));

  useEffect(() => {
    if (!supabaseAuth) return;

    let active = true;
    const { data: { subscription } } = supabaseAuth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession?.user.email_confirmed_at ? nextSession : null);
      setIsLoading(false);
    });

    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const callbackErrorCode = url.searchParams.get("error_code") ?? fragment.get("error_code");
    const isConfirmation = url.pathname === "/login" && (url.searchParams.has("code") || Boolean(callbackErrorCode));

    if (isConfirmation) {
      void supabaseAuth.initialize().then(({ error }) => {
        if (!active) return;
        const current = new URL(window.location.href);
        if (current.pathname !== url.pathname) return;
        if (error || current.searchParams.has("code") || callbackErrorCode) {
          const fallback = "Si ya confirmaste tu correo, inicia sesión con tu contraseña. Si el enlace venció, solicita otro registro.";
          toast.add({
            title: "No se pudo completar la confirmación",
            description: callbackErrorCode === "otp_expired"
              ? "El enlace de confirmación venció o ya fue usado."
              : getAuthErrorMessage(error, fallback),
            type: "error",
          });
          for (const name of ["code", "error", "error_code", "error_description", "sb_flow_id"]) {
            current.searchParams.delete(name);
          }
          if (fragment.has("error_code")) current.hash = "";
          window.history.replaceState(window.history.state, "", current);
        }
      });
    }

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={{ session, isLoading }}>{children}</AuthContext.Provider>;
}
