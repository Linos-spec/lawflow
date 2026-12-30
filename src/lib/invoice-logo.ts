import sharp from "sharp";

// Accept file data only. Decode, bound and re-encode before including an
// image in client emails. This also strips metadata such as GPS coordinates.
export async function normalizeInvoiceLogo(data: string) {
  const source = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  if (
    source.length > 2 * 1024 * 1024 ||
    !(
      source.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
      source.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))
    )
  )
    throw new Error("Invalid logo");
  const png = await sharp(source, { limitInputPixels: 16000000 })
    .rotate()
    .resize(480, 200, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  return "data:image/png;base64," + png.toString("base64");
}
