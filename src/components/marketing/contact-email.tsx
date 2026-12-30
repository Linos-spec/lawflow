import { Fragment } from "react";

const address = "info@linosconsulting.com";
const labels = {
  address,
  sales: "Talk to us",
  security: "Request a security call",
};

// Cloudflare normally replaces mailto anchors before React hydrates. Scope its
// opt-out to this public contact link. Only static strings enter the HTML.
export function ContactEmail({ kind = "address" }: { kind?: keyof typeof labels }) {
  const label = labels[kind] ?? address;
  return (
    <span
      className={kind === "security" ? "contact-call" : "contact-email"}
      dangerouslySetInnerHTML={{
        __html: `<!--email_off--><a href="mailto:${address}">${label}</a><!--/email_off-->`,
      }}
    />
  );
}

export function ContactText({ text }: { text: string }) {
  return text.split(address).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <ContactEmail />}
      {part}
    </Fragment>
  ));
}
