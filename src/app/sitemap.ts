import type { MetadataRoute } from "next";
import { LAST_MODIFIED, SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, lastModified: LAST_MODIFIED },
    { url: `${SITE_URL}/privacidad`, lastModified: LAST_MODIFIED },
  ];
}
