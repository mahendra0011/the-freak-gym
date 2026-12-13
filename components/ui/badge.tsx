import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("os-badge", {
  variants: {
    variant: {
      default: "os-badge-accent",
      solid: "bg-os-accent text-[color:var(--os-accent-contrast)] border-transparent",
      secondary: "os-badge",
      outline: "border-os-line bg-transparent text-os-muted",
      success: "os-badge-success",
      warning: "os-badge-warning",
      danger: "os-badge-danger",
      muted: "os-badge-muted",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
