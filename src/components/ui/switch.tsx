"use client";
import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";
export function Switch({ className, ...props }: React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>) {
  return <SwitchPrimitive.Root className={cn("relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-0 bg-[#d5d9d4] transition-colors data-[state=checked]:bg-[#286b4b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#286b4b] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50", className)} {...props}><SwitchPrimitive.Thumb className="pointer-events-none block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[18px]"/></SwitchPrimitive.Root>;
}
