import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[var(--color-primary-hover)]",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:bg-destructive/60 dark:focus-visible:ring-destructive/40",
        // Opens a confirmation before taking something away: red, without the weight of the final action.
        "destructive-outline":
          "border border-destructive/40 bg-background text-destructive hover:bg-destructive/10 focus-visible:ring-destructive/20",
        "destructive-ghost":
          "text-destructive hover:bg-destructive/10 focus-visible:ring-destructive/20",
        outline:
          "border bg-background text-foreground hover:bg-accent hover:text-accent-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-[var(--color-brand-600)] underline-offset-4 hover:underline",
        "muted-link": "text-muted-foreground underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[var(--height-control)] px-3 has-[>svg]:px-2.5",
        xs: "h-5.5 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-[var(--height-control-small)] gap-1.5 rounded-md px-2.5 has-[>svg]:px-2",
        "sm-wrap": "h-auto min-h-[var(--height-control-small)] max-w-full gap-1.5 whitespace-normal rounded-md px-2.5 py-1 has-[>svg]:px-2",
        inline: "h-auto gap-1.5 p-0 text-xs",
        touch: "min-h-11 h-auto px-4 py-2 whitespace-normal",
        lg: "h-9 rounded-md px-5 has-[>svg]:px-4",
        icon: "size-7.5",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-6.5",
        "icon-lg": "size-9",
        "icon-touch": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// While its action works (board LC1-A, 2026-11-01): the spinner in the text color before the gerund the owner passes
// («Guardando…»), off for a second click but not dimmed, in the same place.
function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  pending = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    pending?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      aria-busy={pending || undefined}
      disabled={disabled || pending}
      className={cn(buttonVariants({ variant, size, className }), pending && "disabled:opacity-100")}
      {...props}
    >
      {/* With asChild the Slot takes a single element: the child stays alone, without the spinner. */}
      {asChild ? children : <>
        {pending ? <span data-slot="button-spinner" aria-hidden="true" className="inline-block size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" /> : null}
        {children}
      </>}
    </Comp>
  )
}

export { Button, buttonVariants }
