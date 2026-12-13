/** A certificate file is a few KB. A larger one is not read in the browser: the server would refuse it anyway. */
export const maxCertificateFileBytes = 64 * 1024;

/** The file in base64, as the API reads it, binary or text. */
export async function certificateFileContent(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
