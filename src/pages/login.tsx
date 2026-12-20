import { Link, useLocation } from "react-router";

import { AuthForm, PasswordField } from "@/components/layout/auth-form";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authService } from "@/service/auth";

export default function LoginPage() {
  const { state } = useLocation();

  return (
    <AuthForm
      title="Iniciar sesión"
      description="Inicia sesión para disfrutar de tu música favorita."
      submitLabel="Iniciar sesión"
      errorTitle="No se pudo iniciar sesión"
      onSubmit={(fields) => authService.signIn({
        email: String(fields.get("email") ?? ""),
        password: String(fields.get("password") ?? ""),
      })}
      alternate={{ prompt: "¿No tienes cuenta?", label: "Regístrate", to: "/register" }}
      backFallback="/landing"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="login-email" className="font-medium">Correo electrónico</label>
        <Input id="login-email" name="email" type="email" autoComplete="username" required className="h-11" />
      </div>

      <div className="grid">
        <PasswordField id="login-password" autoComplete="current-password" />
        <Link
          to="/forgot-password"
          state={state}
          className={buttonVariants({ variant: "link", className: "min-h-11 justify-self-end px-1" })}
        >
          ¿Olvidaste tu contraseña?
        </Link>
      </div>
    </AuthForm>
  );
}
