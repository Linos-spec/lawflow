export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/portal/", "/sign/", "/admin/"],
    },
    sitemap: "https://legal.linoscore.com/sitemap.xml",
  };
}
