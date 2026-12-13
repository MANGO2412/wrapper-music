import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DrawerClose, DrawerContent } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

interface PlayerDrawerContentProps {
  children: ReactNode;
  headerAction?: ReactNode;
  keepVisibleBehindDrawer?: boolean;
}

export function PlayerDrawerContent({ children, headerAction, keepVisibleBehindDrawer }: PlayerDrawerContentProps) {
  return (
    <DrawerContent
      data-player-fullscreen=""
      className={cn(
        "h-[100dvh] max-h-[100dvh] overflow-hidden border-0 bg-black [&>[data-slot=drawer-swipe-handle]]:after:bg-primary/90 [&>[data-slot=drawer-swipe-handle]]:after:p-1",
        keepVisibleBehindDrawer && "data-[swipe-axis=y]:data-nested-drawer-open:h-dvh data-nested-drawer-open:[--peek:0px] data-nested-drawer-open:[--stack-step:0] [&[data-nested-drawer-open]>[data-slot=drawer-content]]:opacity-100",
      )}
    >
      <div className={cn("mt-1 shrink-0 items-center gap-2 px-4", headerAction ? "flex" : "hidden lg:flex")}>
        <DrawerClose
          aria-label="Cerrar panel"
          render={<Button variant="ghost" size="icon" className="hidden hover:bg-primary lg:inline-flex" />}
        >
          <X aria-hidden="true" className="size-8" />
        </DrawerClose>
        {headerAction && <div className="ml-auto flex">{headerAction}</div>}
      </div>
      {children}
    </DrawerContent>
  );
}
