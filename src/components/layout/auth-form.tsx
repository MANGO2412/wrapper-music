import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";

import { AppBrand } from "@/components/layout/app-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";

interface AuthFormProps {
  title: string;
  description: string;
  submitLabel: string;
  submitNotice: string;
  alternate: { prompt: string; label: string; to: string };
  backFallback: string;
  children: ReactNode;
}

export function AuthForm({ title, description, submitLabel, submitNotice, alternate, backFallback, children }: AuthFormProps) {
  const navigate = useNavigate();
  const [showNotice, setShowNotice] = useState(false);

  return (
    <main lang="es" className="login-screen grid min-h-dvh place-items-center px-4 pt-20 pb-8 text-foreground sm:pb-12">
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        className="fixed top-4 left-4 z-10 size-11"
        aria-label="Volver a la página anterior"
        onClick={() => {
          if (window.history.state?.idx > 0) navigate(-1);
          else navigate(backFallback, { replace: true });
        }}
      >
        <ArrowLeft aria-hidden="true" />
      </Button>
      <div className="flex w-full max-w-md flex-col items-center gap-5 sm:gap-7">
        <Card className="login-card w-full [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(8)]">
          <form
            className="flex flex-col gap-(--card-spacing)"
            onSubmit={(event) => {
              event.preventDefault();
              setShowNotice(true);
            }}
          >
            <CardHeader>
              <div className="mb-3 flex justify-center">
                <AppBrand />
              </div>
              <CardTitle>
                <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              </CardTitle>
              <CardDescription className="italic">{description}</CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-5">
              {children}
              <div>
                <Button type="submit" size="lg" className="min-h-11 w-full">
                  {submitLabel}
                </Button>
                <p role="status" className="text-muted-foreground not-empty:mt-3">
                  {showNotice ? submitNotice : ""}
                </p>
              </div>
            </CardContent>
          </form>
        </Card>

        <p className="text-center text-sm text-muted-foreground">
          {alternate.prompt}{" "}
          <Link to={alternate.to} className={buttonVariants({ variant: "link", className: "min-h-11 px-1" })}>
            {alternate.label}
          </Link>
        </p>
      </div>
    </main>
  );
}

interface PasswordFieldProps {
  id: string;
  autoComplete: "current-password" | "new-password";
}

export function PasswordField({ id, autoComplete }: PasswordFieldProps) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">Contraseña</label>
      <InputGroup className="h-11">
        <InputGroupInput
          id={id}
          type={showPassword ? "text" : "password"}
          autoComplete={autoComplete}
          required
          className="h-full"
        />
        <InputGroupAddon align="inline-end" className="py-0">
          <InputGroupButton
            size="icon-sm"
            className="size-11"
            aria-controls={id}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}
