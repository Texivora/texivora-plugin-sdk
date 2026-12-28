import { z } from 'zod';
import {
  authorLabel,
  authorName,
  namesOf,
  type PluginAuthors,
} from './author.js';
import { generatedDescription } from './describe.js';
import type { PluginEdits } from './edits.js';
import type { Plugin } from './plugin.js';
import { httpsUrl, isRecord } from './utils.js';

/** The texts of a plugin that a form can ask for. */
interface FormTexts {
  name: string;
  /** Who made each part of it. */
  author: PluginAuthors;
  about: { description: string };
  icons: { license: { name: string; url: string } };
}

type AskedFor<Edits, Texts> = Edits extends true
  ? Texts
  : Edits extends object
    ? Texts extends string
      ? never
      : [keyof FormValues<Edits, Texts>] extends [never]
        ? never
        : FormValues<Edits, Texts>
    : never;

/** Whether each thing a condition can give asks for any of these texts. */
type AsksEach<Edits, Texts> = Edits extends true
  ? true
  : Edits extends object
    ? [SureKey<Edits, Texts>] extends [never]
      ? false
      : true
    : false;

/** Whether a form asks for any of these texts, whatever a condition gives. */
type IsSure<Edits, Texts> = false extends AsksEach<Edits, Texts> ? false : true;

type SureKey<Edits, Texts> = Texts extends string
  ? never
  : {
      [Key in keyof Edits & keyof Texts]-?: true extends IsSure<
        Edits[Key],
        Texts[Key]
      >
        ? Key
        : never;
    }[keyof Edits & keyof Texts];

/** The parts with a text that a form asks for, or can under a condition. */
type AskedKey<Edits, Texts> = {
  [Key in keyof Edits & keyof Texts]-?: [
    AskedFor<Edits[Key], Texts[Key]>,
  ] extends [never]
    ? never
    : Key;
}[keyof Edits & keyof Texts];

type Flat<T> = { [Key in keyof T]: T[Key] };

/**
 * The texts that a form asks for when these `Edits` can be made. One that only
 * a condition allows can be missing.
 */
export type FormValues<Edits = PluginEdits, Texts = FormTexts> = Flat<
  {
    [Key in Extract<AskedKey<Edits, Texts>, SureKey<Edits, Texts>>]: AskedFor<
      Edits[Key],
      Texts[Key]
    >;
  } & {
    [Key in Exclude<AskedKey<Edits, Texts>, SureKey<Edits, Texts>>]?: AskedFor<
      Edits[Key],
      Texts[Key]
    >;
  }
>;

type SomeOf<Texts> = Texts extends string
  ? Texts
  : { [Key in keyof Texts]?: SomeOf<Texts[Key]> };

/** The texts that the form of any plugin can ask for. */
export type AnyFormValues = SomeOf<FormTexts>;

/** Where each value of a form is, such as `name` or `icons.license.url`. */
export type EditFieldName<Values> = {
  [Key in keyof Values & string]-?: NonNullable<Values[Key]> extends string
    ? Key
    : `${Key}.${EditFieldName<NonNullable<Values[Key]>>}`;
}[keyof Values & string];

/** One input of the form that edits a plugin, as plain data. */
export interface EditField<Name extends string = EditFieldName<AnyFormValues>> {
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
  Values = AnyFormValues,
  Name extends string = EditFieldName<Values>,
> {
  /** The inputs, in order. There are none when no text can change. */
  fields: readonly EditField<Name>[];
  /** What the inputs start with, to be passed to `edit` when they changed. */
  values: Values;
  /** Checks the values, with messages for people. */
  schema: z.ZodType<Values, Values>;
}

/** An input, with the text it is for and how that is checked. */
interface TextInput extends Omit<EditField, 'name'> {
  path: readonly string[];
  value: string;
  schema: z.ZodType;
}

/** Who made each part, and the parts that can get a name and have none yet. */
function authorNames({ author, edits }: Plugin): PluginAuthors {
  const parts = isRecord(edits?.author) ? Object.keys(edits.author) : [];

  return {
    ...(author === undefined && { plugin: '' }),
    ...Object.fromEntries(parts.map((part) => [part, ''])),
    ...namesOf(author),
  };
}

/** Every text that a form can ask for, in the order it does. */
function textInputs(plugin: Plugin): TextInput[] {
  const license = plugin.type === 'assets' ? plugin.icons?.license : undefined;
  const placeholder = generatedDescription(plugin);

  return [
    {
      path: ['name'],
      label: 'Name',
      type: 'text',
      required: true,
      value: plugin.name,
      schema: z.string().trim().min(1, 'Enter a name.').max(100),
    },
    {
      path: ['about', 'description'],
      label: 'Description',
      type: 'text',
      required: false,
      ...(placeholder && { placeholder }),
      value: plugin.about?.description ?? '',
      schema: z.string().trim().max(300),
    },
    ...Object.entries(authorNames(plugin)).map(
      ([part, name]): TextInput => ({
        path: ['author', part],
        label: authorLabel(part),
        type: 'text',
        required: name !== '',
        value: name,
        // A part that names nobody can be left empty.
        schema: name
          ? authorName.min(1, `Say who made the ${part}.`)
          : authorName,
      }),
    ),
    ...(license
      ? ([
          {
            path: ['icons', 'license', 'name'],
            label: 'License',
            type: 'text',
            required: true,
            value: license.name,
            schema: z
              .string()
              .trim()
              .min(1, 'Say how it can be used.')
              .max(100),
          },
          {
            path: ['icons', 'license', 'url'],
            label: 'License website',
            type: 'url',
            required: true,
            value: license.url,
            schema: httpsUrl('Enter an address with https://.'),
          },
        ] satisfies TextInput[])
      : []),
  ];
}

function isAllowed(
  edits: unknown,
  [part = '', ...rest]: readonly string[],
): boolean {
  const allowed: unknown =
    isRecord(edits) && Object.hasOwn(edits, part) ? edits[part] : false;

  return allowed === true || (rest.length > 0 && isAllowed(allowed, rest));
}

/** An object with something for each input, such as its value, at its path. */
function nest<T>(
  inputs: readonly TextInput[],
  read: (input: TextInput) => T,
  group: (parts: Record<string, unknown>) => unknown = (parts) => parts,
  depth = 0,
): unknown {
  const parts = Map.groupBy(inputs, ({ path }) => path[depth] ?? '');

  return group(
    Object.fromEntries(
      [...parts].map(([part, [input, ...others]]) => [
        part,
        input && input.path.length === depth + 1
          ? read(input)
          : nest(input ? [input, ...others] : [], read, group, depth + 1),
      ]),
    ),
  );
}

/** The form for the texts that a plugin lets change. */
export function editForm(plugin: Plugin): EditForm {
  const inputs = textInputs(plugin).filter(({ path }) =>
    isAllowed(plugin.edits, path),
  );

  return {
    fields: inputs.map(
      ({ path, schema: _schema, value: _value, ...field }) => ({
        name: path.join('.') as EditField['name'],
        ...field,
      }),
    ),
    values: nest(inputs, ({ value }) => value) as EditForm['values'],
    schema: nest(
      inputs,
      ({ schema }) => schema,
      (parts) => z.strictObject(parts as z.ZodRawShape),
    ) as EditForm['schema'],
  };
}
