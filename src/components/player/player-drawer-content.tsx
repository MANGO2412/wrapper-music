import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DrawerClose, DrawerContent } from "@/components/ui/drawer";

export function PlayerDrawerContent({ children }: { children: ReactNode }) {
  return (
    <DrawerContent
      data-player-fullscreen=""
      className="h-[100dvh] max-h-[100dvh] overflow-hidden border-0 bg-black [&>[data-slot=drawer-swipe-handle]]:after:bg-primary/90 [&>[data-slot=drawer-swipe-handle]]:after:p-1"
    >
      <DrawerClose
        aria-label="Cerrar panel"
        render={
          <Button
            variant="ghost"
            size="icon"
            className="mt-1 ml-4 hidden self-start lg:inline-flex hover:bg-primary"
          />
        }
      >
        <X aria-hidden="true"  className="size-8"/>
      </DrawerClose>
      {children}
    </DrawerContent>
  );
}
