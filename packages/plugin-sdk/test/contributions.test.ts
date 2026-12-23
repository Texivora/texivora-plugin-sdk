import { expect, it } from 'vite-plus/test';
import {
  type Contributions,
  definePlugin,
  type IconPack,
  InvalidContributionError,
} from '../src/index.js';

const license = { name: 'ISC', url: 'https://example.com/license' };

it('keeps an icon pack as plain data', () => {
  const plugin = definePlugin({
    name: 'Shapes',
    contributions: { iconPack: { icons: './icons.json', license } },
  });

  expect(JSON.parse(JSON.stringify(plugin))).toEqual(plugin);
});

it('takes icons from the plugin or a package it depends on', () => {
  for (const icons of [
    './icons.json',
    './sets/icons.json',
    'shapes/icons.json',
    '@scope/shapes/icons.json',
  ]) {
    expect(() =>
      definePlugin({
        name: 'Shapes',
        contributions: { iconPack: { icons, license } },
      }),
    ).not.toThrow();
  }

  for (const icons of [
    '../icons.json',
    './../icons.json',
    './sets/../../icons.json',
    'shapes/../icons.json',
    '/icons.json',
    'C:/icons.json',
    'https://example.com/icons.json',
    'data:application/json,{}/icons.json',
    'icons.json',
    './icons.js',
    '',
  ]) {
    expect(
      () =>
        definePlugin({
          name: 'Shapes',
          contributions: { iconPack: { icons, license } },
        }),
      icons,
    ).toThrow(InvalidContributionError);
  }
});

it('refuses unknown contributions, fields and unlicensed icons', () => {
  const icons = './icons.json';

  for (const contributions of [
    { widget: {} },
    { toString: {} },
    { iconPack: undefined },
    { iconPack: { icons } },
    { iconPack: { icons, license: { ...license, url: 'javascript:0' } } },
    { iconPack: { icons, license, load: () => ({}) } },
  ]) {
    expect(() =>
      definePlugin({ name: 'Invalid', contributions } as never),
    ).toThrow(InvalidContributionError);
  }
});

function typeContracts() {
  const brands: IconPack = { icons: './icons.json', license, brands: true };
  // @ts-expect-error a pack names its license
  const unlicensed: IconPack = { icons: './icons.json' };
  // @ts-expect-error unknown contribution
  const unknown: Contributions = { widget: {} };

  return [brands, unlicensed, unknown];
}

void typeContracts;
