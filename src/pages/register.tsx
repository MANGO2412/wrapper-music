import { AuthForm, PasswordField } from "@/components/layout/auth-form";
import { Input } from "@/components/ui/input";

export default function RegisterPage() {
  return (
    <AuthForm
      title="Crear cuenta"
      description="Regístrate para disfrutar de tu música favorita."
      submitLabel="Crear cuenta"
      submitNotice="El registro aún no está disponible"
      alternate={{ prompt: "¿Ya tienes cuenta?", label: "Inicia sesión", to: "/login" }}
      backFallback="/login"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="register-username" className="font-medium">Nombre de usuario</label>
        <Input id="register-username" type="text" autoComplete="username" required className="h-11" />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="register-email" className="font-medium">Correo electrónico</label>
        <Input id="register-email" type="email" autoComplete="email" required className="h-11" />
      </div>

      <PasswordField id="register-password" autoComplete="new-password" />

      <div className="flex flex-col gap-2">
        <label htmlFor="register-age" className="font-medium">Edad</label>
        <Input id="register-age" type="number" inputMode="numeric" min={1} step={1} required className="h-11" />
      </div>
    </AuthForm>
  );
}
