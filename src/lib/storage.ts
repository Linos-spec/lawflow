// Database storage is the supported backend. Setting SPACES_* alone must
// never disable existing uploads. Keep the size limit until migration is tested.
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export type StoredRef = {
  storageKey: string | null;
  data: Uint8Array<ArrayBuffer> | null;
};

/** Persist a file. Returns how/where it was stored. */
export async function saveFile(
  buffer: Buffer,
  _key: string,
): Promise<StoredRef> {
  // DB-backed MVP. Build a Uint8Array over a concrete ArrayBuffer so the type
  // matches Prisma's Bytes input (Uint8Array<ArrayBuffer>, not <ArrayBufferLike>).
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(buffer);
  return { storageKey: null, data: bytes };
}

/** Read a file back from wherever it was stored. */
export async function readFile(ref: {
  storageKey: string | null;
  data: Uint8Array | null;
}): Promise<Buffer> {
  if (ref.storageKey && !ref.data)
    throw new Error("External document storage is unavailable.");
  if (ref.data) return Buffer.from(ref.data);
  throw new Error("No file data available");
}
export function isSpacesEnabled() {
  return false;
}
