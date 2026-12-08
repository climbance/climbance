import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

// M3's common buttons at density -2: `web-app/design-system.md`. Round,
// squaring toward 8px while pressed, with the state layer in place of a fade
const disabledLabel = "disabled:text-on-surface/38"
const disabledFill = "disabled:bg-on-surface/10"
const pressed = "press-layer active:rounded-md"

const buttonVariants = cva(
  `group/button relative inline-flex shrink-0 touch-target items-center justify-center rounded-full border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-[color,background-color,border-color,border-radius] duration-150 outline-none select-none focus-visible:border-ring disabled:pointer-events-none ${disabledLabel} aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0`,
  {
    variants: {
      variant: {
        default: `bg-primary text-primary-foreground ${pressed} ${disabledFill}`,
        // a page fills an outlined press through --outline-fill, as the
        // login's providers
        outline: `border-outline-variant bg-[var(--outline-fill,transparent)] text-on-surface-variant focus-visible:border-outline-variant disabled:border-on-surface/12 ${pressed}`,
        secondary: `bg-secondary text-secondary-foreground ${pressed} ${disabledFill}`,
        // M3's text button, in the surface's content colour rather than
        // primary: a label in primary would read as the page's act
        ghost: `bg-transparent hover:text-foreground aria-expanded:text-foreground ${pressed}`,
        destructive: `bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 dark:bg-destructive/20 dark:hover:bg-destructive/30 ${pressed} ${disabledFill}`,
        link: "text-primary underline-offset-4 hover:underline",
      },
      // 32px for every press a page lays out, 56px for a hero's act
      size: {
        default:
          "h-8 gap-1.5 px-4 text-meta [&_svg:not([class*='size-'])]:size-5",
        compact:
          "h-8 gap-1 px-3 text-meta [&_svg:not([class*='size-'])]:size-3.5",
        hero: "h-14 gap-2 px-6 text-body [&_svg:not([class*='size-'])]:size-6",
        icon: "size-8 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    compoundVariants: [
      {
        variant: "ghost",
        size: "icon",
        className:
          "text-on-surface-variant hover:text-on-surface-variant aria-expanded:text-on-surface-variant",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  busy,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    // a press whose act is running: its label stays, transparent under a
    // spinner, so the press keeps its width and its name
    busy?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={busy === undefined ? disabled : disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy === undefined ? (
        children
      ) : (
        <>
          {/* the button's own gap, inherited, spaces an icon from the label */}
          <span className={cn("inline-flex items-center gap-[inherit]", busy && "opacity-0")}>
            {children}
          </span>
          {busy && (
            <span aria-hidden className="absolute inset-0 grid place-items-center">
              <LoaderCircle className="motion-safe:animate-spin" />
            </span>
          )}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
