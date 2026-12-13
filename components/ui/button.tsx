import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "os-btn cursor-pointer disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "os-btn-primary",
        secondary: "os-btn-secondary",
        outline: "os-btn-secondary",
        ghost: "os-btn-ghost",
        link: "border-transparent bg-transparent text-os-accent underline-offset-4 hover:underline",
        danger: "os-btn-danger",
        glow: "os-btn-primary",
        "glow-red": "os-btn-danger",
        "glow-emerald": "os-btn-success",
      },
      size: {
        sm: "os-btn-sm",
        default: "",
        lg: "os-btn-lg",
        icon: "os-icon-btn",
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
