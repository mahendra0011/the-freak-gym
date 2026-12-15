"use client";

import { useState } from "react";
import Image from "next/image";
import { X, ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { galleryItems } from "@/data/gallery";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import GsapStagger from "@/components/ui/GsapStagger";
import DollyGallery from "@/components/reactbits/DollyGallery";
import { useWebsiteSections } from "@/components/providers/WebsiteProvider";

export default function Gallery() {
  const cms = useWebsiteSections();
  const galleryHeading = cms.Gallery?.heading?.trim() || "Inside The Arena";
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  return (
    <section
      id="gallery"
      className="relative border-t border-border bg-card/20 py-20 md:py-28"
    >
      <div className="mx-auto max-w-7xl px-5 md:px-10">
        <Tabs defaultValue="dolly">
          <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                Facilities &amp; Floor
              </p>
              <h2 className="mt-2 font-display text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] text-foreground uppercase">
                {galleryHeading}
              </h2>
            </div>

            <TabsList>
              <TabsTrigger value="dolly">Dolly Gallery</TabsTrigger>
              <TabsTrigger value="grid">Bento Grid</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="dolly" className="mt-0">
            <DollyGallery
              items={galleryItems}
              onSelect={(idx) => setLightboxIdx(idx)}
            />
          </TabsContent>

          <TabsContent value="grid" className="mt-0">
            <GsapStagger
              className="grid auto-rows-[220px] grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 md:auto-rows-[240px]"
              stagger={0.07}
            >
              {galleryItems.map((item, idx) => (
                <button
                  key={item.id}
                  onClick={() => setLightboxIdx(idx)}
                  className={`group relative cursor-pointer overflow-hidden rounded-xl border border-border bg-card text-left transition-colors hover:border-white/25 ${item.span}`}
                >
                  <Image
                    src={item.image}
                    alt={item.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <div className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-lg bg-black/60 text-white opacity-0 backdrop-blur-md transition group-hover:opacity-100">
                    <Maximize2 className="h-4 w-4" />
                  </div>
                  <div className="absolute bottom-4 left-4">
                    <span className="block text-[11px] font-semibold tracking-wider text-blue-400 uppercase">
                      {item.zone}
                    </span>
                    <span className="font-display text-2xl text-white uppercase">
                      {item.title}
                    </span>
                  </div>
                </button>
              ))}
            </GsapStagger>
          </TabsContent>
        </Tabs>
      </div>

      {/* Lightbox */}
      {lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          onClick={() => setLightboxIdx(null)}
        >
          <Button
            variant="secondary"
            size="icon"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close lightbox"
            className="absolute top-5 right-5 rounded-full"
          >
            <X className="h-4 w-4" />
          </Button>

          <Button
            variant="secondary"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx(
                (lightboxIdx - 1 + galleryItems.length) % galleryItems.length
              );
            }}
            aria-label="Previous photo"
            className="absolute left-4 rounded-full"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <div
            className="relative aspect-[16/10] w-full max-w-4xl overflow-hidden rounded-xl border border-border"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={galleryItems[lightboxIdx].image}
              alt={galleryItems[lightboxIdx].title}
              fill
              sizes="90vw"
              className="object-cover"
            />
            <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/90 p-6">
              <span className="text-xs font-semibold tracking-wider text-blue-400 uppercase">
                {galleryItems[lightboxIdx].zone}
              </span>
              <h4 className="font-display text-3xl text-white uppercase">
                {galleryItems[lightboxIdx].title}
              </h4>
            </div>
          </div>

          <Button
            variant="secondary"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIdx((lightboxIdx + 1) % galleryItems.length);
            }}
            aria-label="Next photo"
            className="absolute right-4 rounded-full"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </section>
  );
}
