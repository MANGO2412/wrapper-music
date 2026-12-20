import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";

import { AuthForm, PasswordField } from "@/components/layout/auth-form";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { createPasswordRecovery } from "@/service/auth";

const recoveryPath = "/forgot-password";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { "*": step } = useParams();
  const recovery = useRef<ReturnType<typeof createPasswordRecovery> | null>(null);
  const [progress, setProgress] = useState<"code" | "new-password" | null>(null);

  useEffect(() => () => {
    const active = recovery.current;
    recovery.current = null;
    void active?.close().catch(() => undefined);
  }, []);

  function restart() {
    const active = recovery.current;
    recovery.current = null;
    setProgress(null);
    void active?.close().catch(() => undefined);
  }

  const requestAnother = { label: "Solicitar otro código", to: recoveryPath, replace: true, onClick: restart };

  if (step === "code" && progress === "new-password") {
    return <Navigate to={`${recoveryPath}/new-password`} replace state={state} />;
  }

  if (step === "code" && progress === "code") {
    return (
      <AuthForm
        key="code"
        title="Ingresa el código"
        description="Si hay una cuenta asociada a este correo, recibirás un código de seis dígitos."
        submitLabel="Verificar código"
        errorTitle="No se pudo verificar el código"
        alternate={requestAnother}
        backFallback={recoveryPath}
        onSubmit={async (fields) => {
          const active = recovery.current;
          if (!active) return;
          await active.verifyCode(String(fields.get("code") ?? ""));
          if (recovery.current !== active) return;
          setProgress("new-password");
        }}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor="recovery-code" className="font-medium">Código de recuperación</label>
          <Input id="recovery-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]{6}" maxLength={6} required className="h-11" />
        </div>
      </AuthForm>
    );
  }

  if (step === "new-password" && progress === "new-password") {
    return (
      <AuthForm
        key="new-password"
        title="Cambia tu contraseña"
        description="Ingresa tu nueva contraseña y escríbela de nuevo para confirmarla."
        submitLabel="Cambiar contraseña"
        errorTitle="No se pudo cambiar la contraseña"
        alternate={requestAnother}
        backFallback={recoveryPath}
        onSubmit={async (fields) => {
          const active = recovery.current;
          if (!active) return;
          await active.updatePassword(String(fields.get("password") ?? ""), String(fields.get("confirmation") ?? ""));
          if (recovery.current !== active) return;
          navigate("/login", { replace: true, state });
          toast.add({ title: "Contraseña actualizada", description: "Inicia sesión con tu nueva contraseña.", type: "success" });
        }}
      >
        <PasswordField id="recovery-password" label="Nueva contraseña" autoComplete="new-password" />
        <PasswordField id="recovery-confirmation" name="confirmation" label="Confirmar contraseña" autoComplete="new-password" />
      </AuthForm>
    );
  }

  if (step) return <Navigate to={recoveryPath} replace state={state} />;

  return (
    <AuthForm
      key="email"
      title="Recupera tu contraseña"
      description="Ingresa el correo asociado a tu cuenta para solicitar un código de recuperación."
      submitLabel="Enviar código"
      errorTitle="No se pudo enviar el código"
      alternate={{ label: "Volver a iniciar sesión", to: "/login", replace: true }}
      backFallback="/login"
      onSubmit={async (fields) => {
        restart();
        const active = createPasswordRecovery(String(fields.get("email") ?? ""));
        recovery.current = active;
        await active.requestCode();
        if (recovery.current !== active) return;
        setProgress("code");
        navigate(`${recoveryPath}/code`, { replace: true, state });
      }}
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="recovery-email" className="font-medium">Correo electrónico</label>
        <Input id="recovery-email" name="email" type="email" autoComplete="email" required className="h-11" />
      </div>
    </AuthForm>
  );
}
