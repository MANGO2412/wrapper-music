import { Dialog } from "@base-ui/react/dialog";
import { Field } from "@base-ui/react/field";
import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { authService, getAuthErrorMessage } from "@/service/auth";

type ProfileDialogProps = { kind: "username"; username: string } | { kind: "password" };

function ProfileField({ label, ...props }: ComponentProps<typeof Input> & { label: string }) {
  const id = useId();

  return (
    <Field.Root className="flex flex-col gap-2">
      <Field.Label htmlFor={id} className="text-sm font-medium">{label}</Field.Label>
      <Input {...props} id={id} required />
    </Field.Root>
  );
}

export function ProfileDialog(props: ProfileDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<"save" | "code" | null>(null);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<"required" | "sent" | null>(null);
  const submitting = useRef(false);
  const focusVerification = useRef(false);
  const codeInput = useRef<HTMLInputElement>(null);
  const sendCodeButton = useRef<HTMLButtonElement>(null);
  const editingName = props.kind === "username";
  const title = editingName ? "Editar nombre de usuario" : "Cambiar contraseña";

  useEffect(() => {
    if (pending || !focusVerification.current) return;
    focusVerification.current = false;
    if (verification === "sent") codeInput.current?.focus();
    else sendCodeButton.current?.focus();
  }, [pending, verification]);

  async function run(action: "save" | "code", task: () => Promise<void>) {
    if (submitting.current) return;
    submitting.current = true;
    setPending(action);
    setError("");
    try {
      await task();
    } catch (cause) {
      const fallback = action === "code" ? "No se pudo enviar el código." : "No se pudo guardar el cambio.";
      setError(getAuthErrorMessage(cause, fallback));
    } finally {
      submitting.current = false;
      setPending(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (verification === "required") return;
    const form = event.currentTarget;
    const fields = new FormData(form);

    await run("save", async () => {
      if (editingName) {
        await authService.updateUsername(String(fields.get("username") ?? ""));
      } else {
        const result = await authService.updatePassword({
          currentPassword: String(fields.get("currentPassword") ?? ""),
          password: String(fields.get("password") ?? ""),
          confirmation: String(fields.get("confirmation") ?? ""),
          nonce: verification === "sent" ? String(fields.get("code") ?? "").trim() : undefined,
        });
        if (result === "code-required") {
          focusVerification.current = true;
          setVerification("required");
          return;
        }
      }

      form.reset();
      setOpen(false);
      toast.add({ title: editingName ? "Nombre de usuario actualizado" : "Contraseña actualizada", type: "success" });
    });
  }

  async function requestCode() {
    await run("code", async () => {
      await authService.requestPasswordChangeCode();
      if (codeInput.current) codeInput.current.value = "";
      focusVerification.current = true;
      setVerification("sent");
    });
  }

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen, details) => {
      if (submitting.current) {
        details.cancel();
        return;
      }
      if (nextOpen) {
        setError("");
        setVerification(null);
      }
      setOpen(nextOpen);
    }}>
      <Dialog.Trigger render={<Button variant="outline" size="lg" />}>{title}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-1/2 flex-col gap-4 overflow-y-auto rounded-xl border border-border bg-popover p-5 text-popover-foreground shadow-lg sm:p-6">
          <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
          <form className="flex flex-col gap-5" aria-busy={pending !== null} onSubmit={save}>
            <fieldset className="flex min-w-0 flex-col gap-4" disabled={pending !== null}>
              <legend className="sr-only">{title}</legend>
              {props.kind === "username" ? (
                <ProfileField label="Nombre de usuario" name="username" autoComplete="username" defaultValue={props.username} />
              ) : (
                <>
                  <ProfileField label="Contraseña actual" name="currentPassword" type="password" autoComplete="current-password" />
                  <ProfileField label="Nueva contraseña" name="password" type="password" autoComplete="new-password" />
                  <ProfileField label="Confirma la nueva contraseña" name="confirmation" type="password" autoComplete="new-password" />
                  {verification && (
                    <div className="flex flex-col items-start gap-3">
                      <p role="status" className="text-sm text-muted-foreground">
                        {verification === "sent" ? "Ingresa el código que recibiste por correo." : "Solicita un código por correo para verificar el cambio."}
                      </p>
                      {verification === "sent" && (
                        <ProfileField ref={codeInput} label="Código de verificación" name="code" type="text"
                          inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} />
                      )}
                      <Button ref={sendCodeButton} type="button" variant="outline" onClick={() => void requestCode()}>
                        {pending === "code" ? "Enviando…" : verification === "sent" ? "Reenviar código" : "Enviar código"}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </fieldset>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Dialog.Close render={<Button variant="outline" disabled={pending !== null} />}>Cancelar</Dialog.Close>
              <Button type="submit" disabled={pending !== null || verification === "required"}>
                {pending === "save" ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
