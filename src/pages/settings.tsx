import { LogOut, Settings as SettingsIcon } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";

import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { toast } from "@/components/ui/toast";
import { authService, getAuthErrorMessage } from "@/service/auth";

export default function Settings() {
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function signOut() {
    setIsSigningOut(true);
    try {
      await authService.signOut();
      navigate("/login", { replace: true });
    } catch (error) {
      toast.add({
        title: "No se pudo cerrar sesión",
        description: getAuthErrorMessage(error, "Inténtalo de nuevo en unos momentos."),
        type: "error",
      });
      setIsSigningOut(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SettingsIcon />
          </EmptyMedia>
          <EmptyTitle>Ajustes</EmptyTitle>
          <EmptyDescription>Administra tu sesión en este navegador.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" variant="outline" disabled={isSigningOut} onClick={signOut}>
            <LogOut data-icon="inline-start" aria-hidden="true" />
            {isSigningOut ? "Cerrando sesión…" : "Cerrar sesión"}
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
