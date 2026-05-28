import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';

/**
 * Sanitizes a filename to prevent path traversal and ensure compatibility.
 * Replaces any character that is not alphanumeric, hyphen, underscore, or dot with an underscore.
 */
export function sanitizeFilename(filename: string): string {
  const parsed = path.parse(filename);
  const safeName = parsed.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeExt = parsed.ext.replace(/[^.a-zA-Z0-9]/g, '');
  return `${safeName}${safeExt}`;
}

/**
 * Coordinator to save uploaded document buffers under backend/data/uploads using safe-sanitized filenames.
 * Appends a unique UUID prefix to ensure no collisions.
 * 
 * @param buffer - File data buffer.
 * @param originalname - The client-supplied file name.
 * @returns The resolved absolute path of the saved file.
 */
export async function saveUploadedDocumentFile(
  buffer: Buffer,
  originalname: string
): Promise<string> {
  // Save under backend/data/uploads.
  // Resolve path relative to __dirname inside backend/src/services/files
  const uploadDir = path.resolve(__dirname, '../../../data/uploads');

  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const sanitized = sanitizeFilename(originalname);
  const uniqueFilename = `${uuidv4()}-${sanitized}`;
  const targetPath = path.join(uploadDir, uniqueFilename);

  await fs.promises.writeFile(targetPath, buffer);

  // Return absolute path so it can be reliably accessed in subsequent OCR/extraction services.
  return targetPath;
}
