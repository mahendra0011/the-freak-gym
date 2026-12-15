"use client";

import { Mail, MailCheck, Smartphone } from "lucide-react";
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
          Email
        </TabsTrigger>
        <TabsTrigger value="phone">
          <Smartphone className="h-3.5 w-3.5" />
          Phone
        </TabsTrigger>
        <TabsTrigger value="email-otp">
          <MailCheck className="h-3.5 w-3.5" />
          Email OTP
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
