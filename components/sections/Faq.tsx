"use client";

import { faqs } from "@/data/faq";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardContent } from "@/components/ui/card";

export default function Faq() {
  return (
    <section id="faq" className="relative bg-background py-20 md:py-28">
      <div className="mx-auto max-w-4xl px-5 md:px-10">
        <div className="mb-12 text-center">
          <p className="text-xs font-semibold tracking-wider text-brand-soft uppercase">
            Got Questions?
          </p>
          <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
            Frequently Asked
          </h2>
        </div>

        <Card className="border-border bg-card">
          <CardContent className="p-5 md:p-8">
            <Accordion type="single" collapsible defaultValue="item-0">
              {faqs.map((item, idx) => (
                <AccordionItem key={item.q} value={`item-${idx}`}>
                  <AccordionTrigger>{item.q}</AccordionTrigger>
                  <AccordionContent>{item.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
