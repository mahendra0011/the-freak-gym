"use client";

import { Mail, Smartphone } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Method } from "./types";

export default function MethodTabs({
  method,
  onChange,
}: {
  method: Method;
  onChange: (m: Method) => void;
}) {
  return (
    <Tabs
      value={method}
      onValueChange={(value) => onChange(value as Method)}
      className="mt-6"
    >
      <TabsList aria-label="Login method">
        <TabsTrigger value="email">
          <Mail className="h-3.5 w-3.5" />
          Email + Password
        </TabsTrigger>
        <TabsTrigger value="phone">
          <Smartphone className="h-3.5 w-3.5" />
          Phone OTP (SMS)
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
