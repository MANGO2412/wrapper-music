import { Avatar } from "@base-ui/react/avatar";
import { CalendarDays, CircleUserRound, LogOut } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";

import { ProfileDialog } from "@/components/account/profile-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/context/auth-context";
import { authService, getAuthErrorMessage } from "@/service/auth";

const dateFormatter = new Intl.DateTimeFormat("es", { dateStyle: "long" });

export default function AccountPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  if (!session) return null;

  const { user } = session;
  const savedUsername: unknown = user.user_metadata.username;
  const savedAvatar: unknown = user.user_metadata.avatar_url;
  const age: unknown = user.user_metadata.age;
  const username = typeof savedUsername === "string" ? savedUsername.trim() : "";
  const avatarUrl = typeof savedAvatar === "string" ? savedAvatar.trim() : "";
  const joinedAt = new Date(user.created_at);
  const dateLabel = Number.isNaN(joinedAt.getTime()) ? "" : dateFormatter.format(joinedAt);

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
    <main lang="es" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
        <div aria-hidden="true" className="relative h-32 overflow-hidden bg-linear-to-br from-primary via-primary/75 to-accent sm:h-44">
          <div className="absolute -top-36 -right-10 size-96 rounded-full border border-primary-foreground/25 sm:right-8" />
          <div className="absolute -top-40 -right-24 size-112 rounded-full border border-primary-foreground/20 sm:-right-8" />
          <div className="absolute -top-44 -right-38 size-128 rounded-full border border-primary-foreground/15 sm:-right-24" />
        </div>
        <div className="relative -mt-12 flex flex-col items-center gap-2 px-4 pb-6 text-center sm:-mt-14 sm:pb-8">
          <Avatar.Root className="mb-1 flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-card bg-muted text-muted-foreground sm:size-28">
            {avatarUrl && <Avatar.Image src={avatarUrl} alt="Avatar de tu cuenta" className="size-full object-cover" referrerPolicy="no-referrer" />}
            <Avatar.Fallback>
              <CircleUserRound className="size-10" aria-hidden="true" />
            </Avatar.Fallback>
          </Avatar.Root>
          <h1 className="max-w-full wrap-break-word text-2xl font-semibold sm:text-3xl">{username || "Cuenta"}</h1>
          {dateLabel && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              <span>Empezo a usar Wrapper Music desde  <time dateTime={user.created_at}>{dateLabel}</time></span>
            </p>
          )}
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
        <Card>
          <CardHeader>
            <CardTitle><h2>Datos del perfil</h2></CardTitle>
          </CardHeader>
          <CardContent className="flex-1">
            <dl className="flex min-w-0 flex-col gap-3">
              <div>
                <dt className="text-muted-foreground">Nombre de usuario</dt>
                <dd className="wrap-break-word font-medium">{username || "Sin nombre de usuario"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Correo electrónico</dt>
                <dd className="wrap-break-word font-medium">{user.email || "Sin correo electrónico"}</dd>
              </div>
              {typeof age === "number" && Number.isSafeInteger(age) && age > 0 && (
                <div>
                  <dt className="text-muted-foreground">Edad</dt>
                  <dd className="font-medium">{age} años</dd>
                </div>
              )}
            </dl>
          </CardContent>
          <CardFooter>
            <ProfileDialog kind="username" username={username} />
          </CardFooter>
        </Card>

        <Card>
          <CardHeader className="flex-1">
            <CardTitle><h2>Contraseña</h2></CardTitle>
            <CardDescription>Usa tu contraseña actual para elegir una nueva.</CardDescription>
          </CardHeader>
          <CardFooter>
            <ProfileDialog kind="password" />
          </CardFooter>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button type="button" variant="outline" size="lg" disabled={isSigningOut} onClick={signOut}>
          <LogOut data-icon="inline-start" aria-hidden="true" />
          {isSigningOut ? "Cerrando sesión…" : "Cerrar sesión"}
        </Button>
      </div>
    </main>
  );
}
