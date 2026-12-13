"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { useTheme } from "@/components/providers/ThemeProvider";
import { CornerDownLeft, Search, SunMoon } from "lucide-react";
import { OWNER_NAV, QUICK_ADD, ownerCanSee } from "@/lib/os/nav";

/**
 * Ctrl/Cmd+K palette (file 18 §command palette).
 * Navigation + quick actions, filtered by the same permissions as the rail.
 */
export default function CommandPalette({
  role,
  perms = [],
}: {
  role: string;
  perms?: readonly string[];
}) {
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  const groups = OWNER_NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => ownerCanSee(role, i.perm, perms)),
  })).filter((g) => g.items.length > 0);

  const quick = QUICK_ADD.filter((q) => ownerCanSee(role, q.perm, perms));

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Command palette"
      overlayClassName="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm animate-fade"
      contentClassName="fixed left-1/2 top-[12vh] z-[91] w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-os-line bg-os-surface shadow-2xl animate-scale-in"
    >
      <div className="flex items-center gap-2 border-b border-os-line px-4">
        <Search className="h-4 w-4 shrink-0 text-os-muted" />
        <Command.Input
          autoFocus
          placeholder="Search pages, members, actions…"
          className="h-12 w-full bg-transparent text-sm text-os-text outline-none placeholder:text-os-muted"
        />
        <kbd className="hidden rounded border border-os-line px-1.5 py-0.5 text-[10px] text-os-muted sm:block">
          ESC
        </kbd>
      </div>

      <Command.List className="max-h-[58vh] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-8 text-center text-xs text-os-muted">
          Kuch nahi mila — try “members”, “billing”, “diet”.
        </Command.Empty>

        {quick.length > 0 && (
          <Command.Group
            heading="Quick actions"
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-os-muted"
          >
            {quick.map(({ href, label, icon: Icon }) => (
              <Command.Item
                key={href}
                value={`${label} ${href}`}
                onSelect={() => go(href)}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-os-secondary data-[selected=true]:bg-os-accent/12 data-[selected=true]:text-os-text"
              >
                <Icon className="h-4 w-4 text-os-accent" />
                {label}
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {groups.map((group) => (
          <Command.Group
            key={group.label}
            heading={group.label}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-os-muted"
          >
            {group.items.map(({ href, label, icon: Icon, keywords }) => (
              <Command.Item
                key={href}
                value={`${label} ${href} ${(keywords ?? []).join(" ")}`}
                onSelect={() => go(href)}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-os-secondary data-[selected=true]:bg-os-accent/12 data-[selected=true]:text-os-text"
              >
                <Icon className="h-4 w-4 text-os-muted" />
                {label}
                <CornerDownLeft className="ml-auto h-3 w-3 opacity-0 data-[selected=true]:opacity-60" />
              </Command.Item>
            ))}
          </Command.Group>
        ))}

        <Command.Group
          heading="Appearance"
          className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-os-muted"
        >
          <Command.Item
            value="toggle theme light dark system appearance"
            onSelect={() => {
              setTheme(resolvedTheme === "dark" ? "light" : "dark");
              setOpen(false);
            }}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-os-secondary data-[selected=true]:bg-os-accent/12 data-[selected=true]:text-os-text"
          >
            <SunMoon className="h-4 w-4 text-os-muted" />
            Toggle theme
            <span className="ml-auto text-[10px] text-os-muted">
              {resolvedTheme === "dark" ? "Dark → Light" : "Light → Dark"}
            </span>
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
