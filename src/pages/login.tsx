import { AuthForm, PasswordField } from "@/components/layout/auth-form";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  return (
    <AuthForm
      title="Iniciar sesión"
      description="Inicia sesión para disfrutar de tu música favorita."
      submitLabel="Iniciar sesión"
      submitNotice="El inicio de sesión aún no está disponible"
      alternate={{ prompt: "¿No tienes cuenta?", label: "Regístrate", to: "/register" }}
      backFallback="/landing"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="login-email" className="font-medium">Correo electrónico</label>
        <Input id="login-email" type="email" autoComplete="username" required className="h-11" />
      </div>

      <PasswordField id="login-password" autoComplete="current-password" />
    </AuthForm>
  );
}
