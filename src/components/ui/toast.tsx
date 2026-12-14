import { Toast } from "@base-ui/react/toast";
import { CircleAlert, CircleCheck, LoaderCircle, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

interface ToastData {
  leading?: ReactNode;
  body?: ReactNode;
}

export const toast = Toast.createToastManager<ToastData>();

function ToastList() {
  const { toasts } = Toast.useToastManager<ToastData>();

  return toasts.map((item) => (
      <Toast.Root key={item.id} toast={item}
        className="pointer-events-auto rounded-lg border border-border bg-card text-card-foreground shadow-lg transition-[opacity,translate] data-ending-style:-translate-y-2 data-ending-style:opacity-0 data-starting-style:-translate-y-2 data-starting-style:opacity-0">
        <Toast.Content className="flex items-start gap-3 p-3">
          {item.data?.leading}
          {!item.data?.leading && item.type === "loading" && <LoaderCircle aria-hidden className="mt-0.5 size-4 shrink-0 motion-safe:animate-spin" />}
          {item.type === "success" && <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />}
          {item.type === "error" && <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />}
          <div className="min-w-0 flex-1 wrap-break-word">
            <Toast.Title className="text-sm font-medium" />
            <Toast.Description className="text-xs text-muted-foreground" />
            {item.data?.body}
          </div>
          <Toast.Close render={<Button variant="ghost" size="icon-xs" aria-label="Cerrar aviso" />}>
            <X />
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
  ));
}

export function Toaster() {
  return (
    <Toast.Provider toastManager={toast} limit={Number.POSITIVE_INFINITY}>
      <Toast.Portal>
        <Toast.Viewport aria-label="Notificaciones"
          className="pointer-events-none fixed top-[max(1rem,env(safe-area-inset-top))] right-4 z-60 flex max-h-[65dvh] w-[calc(100%-2rem)] max-w-sm flex-col gap-2 overflow-y-auto outline-none [&>*]:shrink-0">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}
