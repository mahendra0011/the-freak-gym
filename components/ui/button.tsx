import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-sans text-sm font-semibold whitespace-nowrap transition-colors duration-200 disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:shrink-0 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 glow-btn",
        secondary:
          "border border-border bg-secondary text-secondary-foreground hover:bg-secondary/80 hover:border-foreground/20",
        outline:
          "border border-border bg-transparent text-foreground hover:bg-accent hover:border-foreground/25",
        ghost:
          "text-muted-foreground hover:bg-accent hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        danger:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 glow-btn-red",
        glow: "bg-primary text-primary-foreground shadow-sm animate-glow hover:bg-primary/90",
        "glow-red":
          "bg-destructive text-destructive-foreground shadow-sm animate-glow-red hover:bg-destructive/90",
        "glow-emerald":
          "bg-emerald text-emerald-foreground shadow-sm animate-glow-emerald hover:bg-emerald/90",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        default: "h-10 px-5 text-sm",
        lg: "h-12 px-6 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
