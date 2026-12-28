import { useNavigate } from "react-router";

import { AuthForm, PasswordField } from "@/components/layout/auth-form";
import { Input } from "@/components/ui/input";
import { generateAvatarUrl } from "@/lib/avatar";
import { authService } from "@/service/auth";

export default function RegisterPage() {
  const navigate = useNavigate();

  return (
    <AuthForm
      title="Crear cuenta"
      description="Regístrate para disfrutar de tu música favorita."
      submitLabel="Crear cuenta"
      errorTitle="No se pudo completar el registro"
      onSubmit={async (fields) => {
        const username = String(fields.get("username") ?? "");
        const result = await authService.register({
          username,
          avatarUrl: generateAvatarUrl(username),
          email: String(fields.get("email") ?? ""),
          password: String(fields.get("password") ?? ""),
          confirmation: String(fields.get("confirmation") ?? ""),
          age: Number(fields.get("age")),
        });
        navigate(result === "signed-in" ? "/home" : "/confirm-email", { replace: true });
      }}
      alternate={{ prompt: "¿Ya tienes cuenta?", label: "Inicia sesión", to: "/login" }}
      backFallback="/login"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="register-username" className="font-medium">Nombre de usuario</label>
        <Input id="register-username" name="username" type="text" autoComplete="username" required className="h-11" />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="register-email" className="font-medium">Correo electrónico</label>
        <Input id="register-email" name="email" type="email" autoComplete="email" required className="h-11" />
      </div>

      <PasswordField id="register-password" autoComplete="new-password" />
      <PasswordField id="register-confirmation" name="confirmation" label="Confirmar contraseña" autoComplete="new-password" />

      <div className="flex flex-col gap-2">
        <label htmlFor="register-age" className="font-medium">Edad</label>
        <Input id="register-age" name="age" type="number" inputMode="numeric" min={1} step={1} required className="h-11" />
      </div>
    </AuthForm>
  );
}
