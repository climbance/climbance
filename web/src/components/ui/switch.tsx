"use client"

import * as React from "react"
import { Switch as SwitchPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

// M3's switch at the default size: a 52x32 track, its thumb 16px off, 24px on
// and 28px while held. The offsets count from inside the track's 1px border,
// and so does the ::after that grows its target to 48px. Off, it is M3's
// unselected switch: the highest surface container inside a 2px outline, the
// inset shadow adding the second pixel, and a thumb in the outline colour
function Switch({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 data-[size=default]:after:-inset-y-[9px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-8 data-[size=default]:w-[52px] data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:bg-primary data-unchecked:border-outline data-unchecked:bg-surface-container-highest data-unchecked:shadow-[inset_0_0_0_1px_var(--md-sys-color-outline)] data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full bg-background ring-0 transition-transform motion-safe:transition-[translate,width,height] motion-safe:duration-150 group-data-[size=sm]/switch:size-3 group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] dark:data-checked:bg-primary-foreground group-data-[size=sm]/switch:data-unchecked:translate-x-0 data-unchecked:bg-outline group-data-[size=default]/switch:size-4 group-data-[size=default]/switch:translate-x-[7px] group-data-[size=default]/switch:data-checked:size-6 group-data-[size=default]/switch:data-checked:translate-x-[23px] group-data-[size=default]/switch:group-[:active:not([data-disabled])]/switch:size-7 group-data-[size=default]/switch:group-[:active:not([data-disabled])]/switch:translate-x-px group-data-[size=default]/switch:group-[:active:not([data-disabled])]/switch:data-checked:translate-x-[21px]"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
