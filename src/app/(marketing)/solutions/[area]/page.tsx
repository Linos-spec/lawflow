import Link from "next/link";
import { notFound } from "next/navigation";
import { PRACTICE_AREAS } from "@/lib/solutions";

const examples: Record<string, [string, string]> = {
  immigration: [
    "Petition inquiry",
    "Collect the applicant and sponsor names, preferred language and any notice dates. Flag matches for counsel before requesting supporting documents.",
  ],
  family: [
    "Parenting consultation",
    "Record other parties and the next hearing. Ask the attorney to review conflicts and decide how to contact the caller privately.",
  ],
  employment: [
    "Separation agreement",
    "Identify the employer, related companies and response deadline. Record who will review the agreement.",
  ],
  "estate-planning": [
    "Estate planning meeting",
    "Identify the prospective client and proposed fiduciaries. Prepare a document checklist for attorney review.",
  ],
  criminal: [
    "Upcoming appearance",
    "Capture the court, hearing date and relevant parties. Assign a reviewer to verify dates and conflicts.",
  ],
  "personal-injury": [
    "Collision inquiry",
    "Record the incident date, parties and insurers. Route the matter to counsel to assess timing and missing records.",
  ],
  business: [
    "Contract review",
    "Capture the contracting entities and affiliates. Check names against existing matters before preparing an engagement letter.",
  ],
  "real-estate": [
    "Purchase agreement",
    "Record buyer, seller and target closing date. Assign a reviewer to confirm the checklist and key dates.",
  ],
  bankruptcy: [
    "Debt consultation",
    "Collect creditor names for conflict review. After approval, organize the financial document checklist.",
  ],
  "civil-litigation": [
    "New complaint",
    "Identify parties, service date and court. Assign counsel to verify response dates and review any conflict matches.",
  ],
};
type Props = { params: Promise<{ area: string }> };
export function generateStaticParams() {
  return PRACTICE_AREAS.map(({ slug }) => ({ area: slug }));
}
async function lookup({ params }: Props) {
  const { area } = await params;
  const segment = PRACTICE_AREAS.find((s) => s.slug === area);
  if (!segment) notFound();
  return segment;
}
export async function generateMetadata(props: Props) {
  const { label, blurb, slug } = await lookup(props);
  return {
    title: label + " intake | Linoscore Legal",
    description: blurb,
    alternates: { canonical: "/solutions/" + slug },
  };
}
export default async function PracticePage(props: Props) {
  const { label, slug, blurb } = await lookup(props);
  const [title, detail] = examples[slug];
  return (
    <>
      <section className="bg-slate-900 text-white pt-32 pb-16 px-6 text-center">
        <Link href="/solutions" className="text-amber-300 underline">
          All solutions
        </Link>
        <h1 className="text-white text-3xl sm:text-4xl font-bold mt-5 mb-4">{label} intake</h1>
        <p className="max-w-xl mx-auto text-lg">{blurb}</p>
      </section>
      <section className="max-w-2xl mx-auto px-6 py-14">
        <p className="text-sm font-semibold text-slate-600">Example workflow</p>
        <h2 className="text-2xl font-bold my-3">{title}</h2>
        <p className="mb-6 leading-7">{detail}</p>
        <Link href={"/register?for=" + slug} className="lf-btn lf-btn-gold">
          Request access
        </Link>
        <Link href="/#sample" className="lf-btn underline">
          Try a sample intake
        </Link>
      </section>
    </>
  );
}
