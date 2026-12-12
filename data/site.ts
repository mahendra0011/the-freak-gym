export const site = {
  name: "THE FREAK GYM",
  shortName: "FREAK",
  tagline: "Jabalpur ka Sabse Bada FREAK",
  description:
    "The Freak Gym in Sadar, Cantt, Jabalpur — high-intensity strength training, bodybuilding, weight loss, functional CrossFit, and certified personal coaching.",
  address:
    "3rd Floor, above Woodland Showroom, Sadar Main Road, Malhotra Compound, Cantt, Jabalpur, Madhya Pradesh 482001",
  shortAddress: "3rd Floor, Above Woodland Showroom, Sadar, Jabalpur",
  phone: "+91 96309 47917",
  phoneHref: "tel:+919630947917",
  whatsapp: "919630947917",
  whatsappMessage:
    "Hi! I visited The Freak Gym website and want to book a Free Trial / know about membership plans.",
  geo: { lat: 23.1545615, lng: 79.9449334 },
  mapsUrl: "https://maps.google.com/maps?cid=1277008806959826035",
  directionsUrl:
    "https://www.google.com/maps/dir/?api=1&destination=23.1545615,79.9449334",
  mapsEmbedUrl:
    "https://www.google.com/maps?q=23.1545615,79.9449334&z=17&output=embed",
  instagram: "https://www.instagram.com/the_freak_gym/",
  instagramHandle: "@the_freak_gym",
  hours: {
    monSat: "6:00 AM – 10:00 PM",
    sun: "9:00 AM – 12:00 PM",
  },
  rating: { value: 4.8, count: 64 },
  highlights: [
    "Air-Conditioned Floor",
    "Certified Trainers",
    "Personal Training",
    "Group Training",
    "Nutrition Counseling",
    "Modern Machines & Free Weights",
  ],
};

export function getWhatsAppUrl(customMessage?: string) {
  const text = encodeURIComponent(customMessage || site.whatsappMessage);
  return `https://wa.me/${site.whatsapp}?text=${text}`;
}
