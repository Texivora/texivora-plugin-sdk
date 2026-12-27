import { z } from 'zod';

/** What an owner can be allowed to change, in the order a form shows it. */
const baseFields = ['name', 'description', 'author'] as const;
const assetsFields = [...baseFields, 'license'] as const;

/** A part of any plugin that it can let its owner change. */
export type EditableField = (typeof baseFields)[number];
/** The same for an `assets` plugin, whose license can change too. */
export type EditableAssetsField = (typeof assetsFields)[number];

export const editableFields = z.array(z.enum(baseFields)).optional();
export const editableAssetsFields = z.array(z.enum(assetsFields)).optional();
