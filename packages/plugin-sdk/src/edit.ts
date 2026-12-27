import { z } from 'zod';
import type { PluginLicense } from './assets.js';
import { generatedDescription } from './describe.js';
import type { EditableAssetsField } from './editable.js';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import { LockedFieldError } from './errors/locked-field.js';
import { httpsUrl } from './https-url.js';
import { issueProperty } from './issue-property.js';
import type { Plugin } from './plugin.js';
import type { PluginAuthor } from './plugin-base.js';

const values = z.strictObject({
  name: z.string().trim().min(1, 'Enter a name.').max(100),
  /** Left empty, the plugin's generated description takes its place. */
  description: z.string().trim().max(300),
  /** Left empty, a plugin without an author still has none. */
  author: z.strictObject({ name: z.string().trim().max(200) }),
  license: z.strictObject({
    name: z.string().trim().min(1, 'Say how it can be used.').max(100),
    url: httpsUrl('Enter an address with https://.'),
  }),
});

const namedAuthor = z.strictObject({
  name: values.shape.author.shape.name.min(1, 'Say who made it.'),
});

/** What the values of this plugin can be. An author can't be taken away. */
function valuesOf({ author }: Plugin) {
  return author ? values.extend({ author: namedAuthor }) : values;
}

/**
 * Checks changes to a plugin that a host receives, before it knows which
 * plugin they are for. That plugin's `edit` decides which of them it takes.
 */
export const pluginChangesSchema = values.partial();

/** Each part of a plugin that can change, with what it changes to. */
export interface PluginValues {
  name: string;
  description: string;
  author: PluginAuthor;
  license: PluginLicense;
}

/** Changes to the `Field`s of a plugin. What is left out stays as it is. */
export type PluginChanges<
  Field extends EditableAssetsField = EditableAssetsField,
> = [Field] extends [never]
  ? Record<string, never>
  : { [Key in Field]?: PluginValues[Key] | undefined };

/** Where each value of a form is, such as `name` or `license.url`. */
export type EditFieldName<
  Values extends Partial<PluginValues> = Partial<PluginValues>,
> = {
  [Key in keyof Values & string]-?: NonNullable<Values[Key]> extends string
    ? Key
    : `${Key}.${keyof NonNullable<Values[Key]> & string}`;
}[keyof Values & string];

/** One input of the form that edits a plugin, as plain data. */
export interface EditField<Name extends string = EditFieldName> {
  /** Where its value is in the form's `values`. */
  name: Name;
  label: string;
  type: 'text' | 'url';
  required: boolean;
  /** What the plugin shows when this is left empty. */
  placeholder?: string;
}

/** Everything a form needs to edit a plugin, without what it looks like. */
export interface EditForm<
  Values extends Partial<PluginValues> = Partial<PluginValues>,
  Name extends string = EditFieldName<Values>,
> {
  /** The inputs, in order. There are none for a plugin that is not editable. */
  fields: readonly EditField<Name>[];
  /** What the inputs start with, to be passed to `edit` when they changed. */
  values: Values;
  /** Checks the values, with messages for people. */
  schema: z.ZodType<Values, Values>;
}

function editableOf({ editable = [] }: Plugin): readonly EditableAssetsField[] {
  return editable;
}

/** What a plugin has for each of its parts that can change. */
function currentValues(plugin: Plugin): PluginValues {
  const license = plugin.type === 'assets' ? plugin.icons?.license : undefined;

  return {
    name: plugin.name,
    description: plugin.about?.description ?? '',
    author: { name: plugin.author?.name ?? '' },
    license: { name: license?.name ?? '', url: license?.url ?? '' },
  };
}

function fieldsOf(field: EditableAssetsField, plugin: Plugin): EditField[] {
  switch (field) {
    case 'name':
      return [{ name: 'name', label: 'Name', type: 'text', required: true }];

    case 'description': {
      const placeholder = generatedDescription(plugin);

      return [
        {
          name: 'description',
          label: 'Description',
          type: 'text',
          required: false,
          ...(placeholder && { placeholder }),
        },
      ];
    }

    case 'author':
      return [
        {
          name: 'author.name',
          label: 'Made by',
          type: 'text',
          required: plugin.author !== undefined,
        },
      ];
    case 'license':
      return [
        {
          name: 'license.name',
          label: 'License',
          type: 'text',
          required: true,
        },
        {
          name: 'license.url',
          label: 'License website',
          type: 'url',
          required: true,
        },
      ];
  }
}

/** The form for what a plugin lets its owner change. */
export function editForm(plugin: Plugin): EditForm {
  const editable = editableOf(plugin);
  const shown = values
    .keyof()
    .options.filter((field) => editable.includes(field));
  const current = currentValues(plugin);
  const { shape } = valuesOf(plugin);

  return {
    fields: shown.flatMap((field) => fieldsOf(field, plugin)),
    values: Object.fromEntries(shown.map((field) => [field, current[field]])),
    schema: z.strictObject(
      Object.fromEntries(shown.map((field) => [field, shape[field]])),
    ) as unknown as EditForm['schema'],
  };
}

function editAbout({ about }: Plugin, description: string | undefined) {
  const { description: before = '', ...rest } = about ?? {};

  if (description === undefined || description === before) {
    return about;
  }

  return description ? { ...rest, description } : rest;
}

/**
 * The plugin with changes made to it, as plain data. It refuses to change what
 * the plugin does not name in `editable`, and that list itself.
 */
export function applyChanges(plugin: Plugin, changes: unknown): Plugin {
  const result = valuesOf(plugin).partial().safeParse(changes);

  if (!result.success) {
    throw new InvalidPluginError({
      property: issueProperty(result.error.issues[0]),
    });
  }

  const { name, description, author, license } = result.data;
  const editable = editableOf(plugin);

  for (const field of values.keyof().options) {
    if (result.data[field] !== undefined && !editable.includes(field)) {
      throw new LockedFieldError({ property: field });
    }
  }

  const about = editAbout(plugin, description);
  const base = {
    ...(name !== undefined && { name }),
    ...(author?.name && { author }),
    ...(about && { about }),
  };

  if (plugin.type === 'feature') {
    return { ...plugin, ...base };
  }

  return {
    ...plugin,
    ...base,
    ...(license && plugin.icons && { icons: { ...plugin.icons, license } }),
  };
}
