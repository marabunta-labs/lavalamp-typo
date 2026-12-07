import LavatypeApp from "@/components/LavatypeApp";
import AboutSection from "@/components/AboutSection";
import { DESCRIPTION, HUB_URL, SITE_NAME, SITE_URL } from "@/lib/site";

const publisher = { "@type": "Organization", name: "Marabunta Labs", url: HUB_URL };

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: DESCRIPTION,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Web",
      inLanguage: ["es", "en"],
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      publisher,
      author: publisher,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      inLanguage: ["es", "en"],
      publisher,
    },
  ],
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <LavatypeApp>
        <AboutSection />
      </LavatypeApp>
    </>
  );
}
