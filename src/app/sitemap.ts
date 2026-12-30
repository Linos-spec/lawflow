import type { MetadataRoute } from "next";
import { PRACTICE_AREAS } from "@/lib/solutions";
import { POLICY_ORDER } from "@/lib/policies";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "",
    "pricing",
    "features",
    "solutions",
    "trust",
    "trust/faq",
    "trust/questionnaire",
    ...PRACTICE_AREAS.map((area) => "solutions/" + area.slug),
    ...POLICY_ORDER.map((slug) => "legal/" + slug),
  ].map((path) => ({ url: "https://legal.linoscore.com/" + path }));
}
