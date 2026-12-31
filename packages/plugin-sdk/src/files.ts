import { z } from 'zod';
import { isRecord } from './utils.js';

/** The SHA-256 of what is in a file, as 64 hexadecimal digits. */
export const fileIdSchema = z.string().regex(/^[a-f\d]{64}$/);

/** A file that a plugin wants to keep, as plain data that was checked. */
const newFileSchema = z.strictObject({
  bytes: z
    .custom<Uint8Array>((value) => value instanceof Uint8Array)
    .refine(({ byteLength }) => byteLength > 0),
  /** Such as `font/woff2`. */
  contentType: z.string().regex(/^[a-z]+\/[a-z0-9][a-z0-9.+-]*$/),
});
export type NewFile = z.infer<typeof newFileSchema>;

export interface StoredFile extends NewFile {
  /** The SHA-256 of its bytes, as 64 hexadecimal digits. */
  id: string;
}

/** A file that a host found. What is in it is only read when that is needed. */
export interface OpenedFile {
  contentType: string;
  /** How many bytes it has. */
  size: number;
  bytes(): Promise<Uint8Array>;
}

/** What a query reads files with. */
export interface PluginFileReader {
  /** The file with this `id`, or nothing when the plugin has none. */
  open(id: string): Promise<OpenedFile | undefined>;
}

/** What an action reads and keeps files with. */
export interface PluginFiles extends PluginFileReader {
  /** Gives the `id` of the file, which is the same for the same bytes. */
  save(file: NewFile): Promise<string>;
}

/** What a host does to keep the files of a plugin, for one call. */
interface FileStore {
  save?: ((file: StoredFile) => Promise<void> | undefined) | undefined;
  open?:
    | ((id: string) => Promise<OpenedFile | undefined> | undefined)
    | undefined;
}

/** What a call gets to work with files, until `close`. */
export function filesFor(store: FileStore) {
  let isOpen = true;

  function check() {
    if (!isOpen) {
      throw new Error('The call that `files` was for has ended');
    }
  }

  const reader: PluginFileReader = {
    open: async (id) => {
      check();

      if (!store.open) {
        throw new Error('A host needs `openFile` for a plugin to read files');
      }

      return store.open(fileIdSchema.parse(id));
    },
  };
  const files: PluginFiles = {
    ...reader,
    save: async (file) => {
      const { bytes, contentType } = newFileSchema.parse(file);
      // A copy, so that it can't change after its `id` was made.
      const copy = Uint8Array.from(bytes);
      const digest = await crypto.subtle.digest('SHA-256', copy);
      const id = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');

      check();

      if (!store.save) {
        throw new Error('A host needs `saveFile` for a plugin to keep files');
      }

      await store.save({ id, bytes: copy, contentType });

      return id;
    },
  };

  return {
    reader: Object.freeze(reader),
    files: Object.freeze(files),
    close: () => {
      isOpen = false;
    },
  };
}

/** The schema of a file that someone gives. */
export interface FileSchema extends z.ZodType<string, string | Blob> {}

/**
 * A file that a query or an action takes. A view gives it the `File` that
 * someone chose. The host keeps that, so the function on the server gets its
 * `id`, for `files.open`.
 */
export function file(): FileSchema {
  // Only the `id` gets to where the schema runs.
  return fileIdSchema.meta({
    title: 'File',
    description: 'The ID of a file that was uploaded.',
  }) as unknown as FileSchema;
}

/** An object with fields and nothing of a class, as an input is made of. */
function isPlain(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && Object.getPrototypeOf(value) === Object.prototype;
}

/** Whether an input has a file that `withUploads` would replace. */
export function hasFiles(input: unknown): boolean {
  if (input instanceof Blob) {
    return true;
  }

  return Array.isArray(input) || isPlain(input)
    ? Object.values(input).some(hasFiles)
    : false;
}

/** The same input, with the `id` that `upload` gives in place of each file. */
export async function withUploads(
  input: unknown,
  upload: (file: Blob) => Promise<string>,
): Promise<unknown> {
  if (input instanceof Blob) {
    return upload(input);
  }

  if (Array.isArray(input)) {
    return Promise.all(input.map((item) => withUploads(item, upload)));
  }

  if (isPlain(input)) {
    return Object.fromEntries(
      await Promise.all(
        Object.entries(input).map(async ([key, value]) => [
          key,
          await withUploads(value, upload),
        ]),
      ),
    );
  }

  return input;
}
