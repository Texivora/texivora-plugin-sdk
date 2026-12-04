import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';

import { tmpdir } from 'node:os';

import { join, resolve } from 'node:path';

import { spawnSync } from 'node:child_process';

const root = process.cwd();
const directory = mkdtempSync(join(tmpdir(), 'texivora-sdk-consumer-'));
const pnpm = process.env.npm_execpath;

if (!pnpm) {
  throw new Error('Run through pnpm test:consumer');
}

function run(args, cwd) {
  const result = spawnSync(process.execPath, [pnpm, ...args], { cwd, stdio: 'inherit' });

  if (result.status !== 0) {
    throw new Error(`Consumer command failed: ${args[0]}`);
  }
}

const artifacts = [];

for (const folder of ['plugin-sdk', 'react', 'devtools', 'devtools-react']) {
  const cwd = join(root, 'packages', folder);
  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'));
  const tarball = join(directory, `${folder}.tgz`);
  run(['pack', '--out', tarball], cwd);
  artifacts.push([pkg.name, `file:${tarball.replaceAll('\\', '/')}`]);
}

writeFileSync(
  join(directory, 'package.json'),
  JSON.stringify({
    name: 'external-sdk-consumer',
    pnpm: { overrides: Object.fromEntries(artifacts) },
    private: true,
    type: 'module',
    dependencies: { ...Object.fromEntries(artifacts), react: '^19.0.0', 'react-dom': '^19.0.0', '@types/react': '^19.0.0' },
  }),
);
writeFileSync(
  join(directory, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      strict: true,
      noEmit: true,
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      target: 'ES2024',
      jsx: 'react-jsx',
      skipLibCheck: true,
    },
    include: ['consumer.ts'],
  }),
);
writeFileSync(
  join(directory, 'consumer.ts'),
  `import { definePlugin, createOnboarding } from '@texivora/plugin-sdk';
import { useOnboarding, OnboardingForm } from '@texivora/plugin-react';
import { createInspector } from '@texivora/plugin-devtools';
import { OnboardingInspector } from '@texivora/plugin-devtools-react';
const plugin = definePlugin({name: 'External', onboarding: {mode: 'form', prompts: {title: {type: 'text', label: 'Title'}}}});
const name: 'External' = plugin.name;
// @ts-expect-error registry identity is not author-provided
definePlugin({name: 'Invalid', id: 'manual'});
// @ts-expect-error unsupported prompt kind
definePlugin({name: 'Invalid', onboarding: {mode: 'form', prompts: {x: {type: 'invalid', label: 'X'}}}});
void [name, createOnboarding, useOnboarding, OnboardingForm, createInspector, OnboardingInspector];
`,
);
writeFileSync(
  join(directory, 'smoke.mjs'),
  `import {createOnboarding} from '@texivora/plugin-sdk';
import {createInspector} from '@texivora/plugin-devtools';
import {OnboardingForm} from '@texivora/plugin-react';
import {OnboardingInspector} from '@texivora/plugin-devtools-react';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const controller = createOnboarding({name:'External'}, {resolve:async()=>({}),submit:async()=>{}});
const inspector = createInspector(controller);
const html = renderToStaticMarkup(createElement(OnboardingForm,{controller},createElement(OnboardingInspector,{inspector})));
if(!html.includes('Onboarding inspector')) throw new Error('External React render failed');
inspector.dispose();controller.dispose();
`,
);
run(['install', '--ignore-scripts'], directory);
const compiler = spawnSync(process.execPath, [resolve(root, 'node_modules/typescript/bin/tsc'), '-p', join(directory, 'tsconfig.json')], {
  stdio: 'inherit',
});

if (compiler.status !== 0) {
  throw new Error('Packed declaration consumer failed');
}

const smoke = spawnSync(process.execPath, [join(directory, 'smoke.mjs')], { cwd: directory, stdio: 'inherit' });

if (smoke.status !== 0) {
  throw new Error('Packed runtime consumer failed');
}

process.stdout.write(`Packed consumer passed in ${directory}\n`);
