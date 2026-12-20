import { MailCheck } from "lucide-react";
import { Link } from "react-router";

import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ConfirmEmailPage() {
  return (
    <main lang="es" className="login-screen grid min-h-dvh place-items-center px-4 py-8 text-foreground">
      <Card className="login-card w-full max-w-md [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(8)]">
        <CardHeader className="justify-items-center gap-3 text-center">
          <MailCheck className="size-10 text-primary" aria-hidden="true" />
          <CardTitle>
            <h1 className="text-2xl font-semibold tracking-tight">Revisa tu correo</h1>
          </CardTitle>
          <CardDescription>
            Recibirás un correo con un enlace para confirmar tu cuenta de Wrapper Music.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/login" className={buttonVariants({ size: "lg", className: "min-h-11 w-full" })}>
            Ir a iniciar sesión
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
