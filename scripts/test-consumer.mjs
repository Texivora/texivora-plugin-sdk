import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = process.cwd();
const directory = mkdtempSync(join(tmpdir(), 'texivora-sdk-consumer-'));
const pnpm = process.env.npm_execpath;

if (!pnpm) {
  throw new Error('Run through pnpm test:consumer');
}

function run(args, cwd) {
  const result = spawnSync(process.execPath, [pnpm, ...args], {
    cwd,
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    throw new Error(`Consumer command failed: ${args[0]}`);
  }
}

const artifacts = [];

for (const folder of [
  'plugin-sdk',
  'drizzle',
  'react',
  'devtools',
  'devtools-react',
  'release',
]) {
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
    dependencies: {
      ...Object.fromEntries(artifacts),
      'drizzle-orm': '^0.45.1',
      react: '^19.0.0',
      'react-dom': '^19.0.0',
      '@types/react': '^19.0.0',
      zod: '^4.0.0',
    },
  }),
);
writeFileSync(
  join(directory, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      strict: true,
      // A plugin's package has to be able to emit its types.
      declaration: true,
      emitDeclarationOnly: true,
      outDir: 'types',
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
  `import { resolveView, view, definePlugin, describePlugin, loadPlugin, createOnboarding, defineServer, createClient, InvalidRequestError, SetupFailedError, SdkError, type FeaturePlugin } from '@texivora/plugin-sdk';
import {z} from 'zod';
import { createPluginRenderer, defineViews, useOnboarding, usePlugin } from '@texivora/plugin-sdk-react';
import { createInspector } from '@texivora/plugin-sdk-devtools';
import { OnboardingInspector } from '@texivora/plugin-sdk-devtools-react';
import { fromDrizzle, toDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const kept = { notes: fromDrizzle(sqliteTable('notes', {id: text().primaryKey(), applicationId: text().notNull(), title: text().notNull()})) };
toDrizzle('notes', kept.notes);
defineServer(definePlugin({type: 'feature', name: 'Kept'}), {tables: kept, queries: {}, actions: {}});
const plugin = definePlugin({type: 'feature', name: 'External', onboarding: {mode: 'form', prompts: {title: {type: 'text', label: 'Title'}}}});
void describePlugin(plugin).category;
// @ts-expect-error every type of section needs a component
createPluginRenderer({text:()=>null});
export const spots = definePlugin({type: 'feature', name: 'Spots', placeholders: {spot: {label: 'Spot', accepts: z.strictObject({view: view({label: z.string()})})}}});
export const guest = definePlugin({type: 'feature', name: 'Guest', uses: {spots}, components: {tag: {props: {label: z.string()}}}, contributes: ({spots}, own) => [spots.spot.add({key: 'tag', view: own.tag})]});
void resolveView;
export const card = definePlugin({type: 'feature', name: 'Card', components: {card: {props: {label: z.string()}}}});
defineViews(card, {card: ({label}) => label.trim()});
// @ts-expect-error every component needs a view
defineViews(card, {});
const external: FeaturePlugin<{onboarding: {readonly mode: 'form'; readonly prompts: {readonly title: {readonly type: 'text'; readonly label: 'Title'}}}}> = plugin;
// @ts-expect-error registry identity is not author-provided
definePlugin({type: 'feature', name: 'Invalid', id: 'manual'});
definePlugin({type: 'assets', name: 'Icons', icons: {file: './icons.json', license: {name: 'MIT', url: 'https://example.com'}}});
const editable = definePlugin({type: 'assets', name: 'Icons', icons: {file: './icons.json', license: {name: 'MIT', url: 'https://example.com'}}}).withEdits({name: true, icons: {count: true}});
const renamed: string = editable.edit({name: 'Mine'}).editForm().values.name;
const loaded: string = loadPlugin(editable).edit({icons: {count: 2}}).name;
// @ts-expect-error its license is not editable
editable.edit({icons: {license: {name: 'ISC', url: 'https://example.com'}}});
definePlugin({...editable, name: 'Copy'});
void [renamed, loaded];
// @ts-expect-error every plugin has a type
definePlugin({name: 'Invalid'});
// @ts-expect-error assets have no actions
definePlugin({type: 'assets', name: 'Invalid', icons: {file: './icons.json', license: {name: 'MIT', url: 'https://example.com'}}, actions: {}});
// @ts-expect-error icons name their license
definePlugin({type: 'assets', name: 'Invalid', icons: {file: './icons.json'}});
// @ts-expect-error unsupported prompt kind
definePlugin({type: 'feature', name: 'Invalid', onboarding: {mode: 'form', prompts: {x: {type: 'invalid', label: 'X'}}}});
void [external, createOnboarding, useOnboarding, createInspector, OnboardingInspector];
export const notes = definePlugin({type:'feature',name:'Notes',queries:{list:{label:'See notes',output:z.array(z.string())}},actions:{create:{label:'Write notes',input:z.object({title:z.string()}),output:z.string()}}});
const server = defineServer(notes,{queries:{list:()=>[]},actions:{create:(_context,input)=>input.title}});
const client = createClient(notes,request=>server.execute(request,{context:{executionId:'fixture',actor:{id:'user'},scope:{workspaceId:'workspace',applicationId:'application',installationId:'installation'}},authorize:()=>true}));
const result:Promise<string> = client.action('create',{title:'Hello'});
const list:Promise<string[]> = client.query('list');
export function useNotes(): Promise<string[]> { return usePlugin(notes).query('list'); }
// @ts-expect-error capability name must be declared
client.query('missing');
// @ts-expect-error wrong input type
client.action('create',{title:123});
// @ts-expect-error a query has a label
definePlugin({type:'feature',name:'Invalid',queries:{list:{output:z.string()}}});
// @ts-expect-error all declared handlers must be implemented
defineServer(notes,{queries:{},actions:{}});
void [result,list];
const refused: Error = new notes.errors.create('Too long.');
// @ts-expect-error it has no such part
new notes.errors.missing('Too long.');
void refused;
const failure = new InvalidRequestError();
const code: string = failure.code;
const familyMatch: boolean = failure instanceof SdkError;
// @ts-expect-error onboarding codes cannot be used as capability codes
new InvalidRequestError('setup_failed');
void [code,familyMatch,SetupFailedError];
`,
);
writeFileSync(
  join(directory, 'smoke.mjs'),
  `import {createOnboarding,definePlugin,describePlugin,loadPlugin,defineServer,createClient,InvalidRequestError,SdkError} from '@texivora/plugin-sdk';
import {z} from 'zod';
import {createInspector} from '@texivora/plugin-sdk-devtools';
import { createPluginRenderer, useOnboarding } from '@texivora/plugin-sdk-react';
import {OnboardingInspector} from '@texivora/plugin-sdk-devtools-react';
import {toDrizzle} from '@texivora/plugin-sdk-drizzle/sqlite';
import {nextRelease} from '@texivora/plugin-sdk-release';
import {getTableColumns} from 'drizzle-orm';
import {createRequire} from 'node:module';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const controller = createOnboarding({type:'feature',name:'External'}, {resolve:async()=>({}),submit:async()=>{}});
const inspector = createInspector(controller);
function Consumer() {
 const snapshot=useOnboarding(controller);
 return createElement('section',null,snapshot.status,createElement(OnboardingInspector,{inspector}));
}
const html = renderToStaticMarkup(createElement(Consumer));
if(!html.includes('Onboarding inspector')) throw new Error('External React render failed');
inspector.dispose();controller.dispose();
const {PluginPage,PluginSources}=createPluginRenderer({text:()=>null,gallery:()=>null,facts:({section})=>createElement('p',null,section.items[0]?.value),source:({source})=>createElement('a',{href:source.url},source.label)});
const shapes=describePlugin(definePlugin({type:'assets',name:'Shapes',about:{description:'Shapes.',sources:{website:{label:'Website',url:'https://example.com'}}},icons:{file:'./icons.json',license:{name:'MIT',url:'https://example.com/license'}}}));
if(renderToStaticMarkup(createElement(PluginPage,{plugin:shapes}))!=='<p>MIT</p>') throw new Error('Packed plugin renderer failed');
if(renderToStaticMarkup(createElement(PluginSources,{plugin:shapes}))!=='<a href="https://example.com">Website</a>') throw new Error('Packed plugin sources failed');
const stored=JSON.stringify(definePlugin({type:'assets',name:'Shapes',icons:{file:'./icons.json',license:{name:'MIT',url:'https://example.com/license'}}}).withEdits({name:true}).edit({name:'Figures'}));
if(loadPlugin(JSON.parse(stored)).editForm().values.name!=='Figures') throw new Error('Packed plugin edit failed');
const contract=definePlugin({type:'feature',name:'Notes',actions:{create:{label:'Write notes',input:z.object({title:z.string()}),output:z.string()}}});
const server=defineServer(contract,{queries:{},actions:{create:(_context,input)=>input.title}});
const host={context:{executionId:'fixture',actor:{id:'user'},scope:{workspaceId:'workspace',installationId:'install'}},authorize:()=>true};
const client=createClient(contract,request=>server.execute(request,host));
if(await client.action('create',{title:'Hello'})!=='Hello') throw new Error('Packed capability invocation failed');
let rejected=false;
try {await server.execute({kind:'action',name:'create',input:{title:123}},host);} catch(error) {rejected=error.code==='invalid_input'&&error instanceof contract.errors.create;}
if(!rejected) throw new Error('Packed schema validation failed');
const kept=toDrizzle('notes',{belongsTo:'project',columns:{title:z.string()}});
if(Object.keys(getTableColumns(kept)).join()!=='id,applicationId,title') throw new Error('Packed Drizzle table failed');
// Drizzle Kit loads a schema this way.
if(nextRelease(definePlugin({type:'feature',name:'Released',version:'0.2.0'})).release.version!=='0.2.0') throw new Error('packed release failed');
createRequire(import.meta.url)('@texivora/plugin-sdk-drizzle/sqlite');
const error=new InvalidRequestError();
if(!(error instanceof Error)||!(error instanceof SdkError)) throw new Error('Packed error family failed');
if(JSON.stringify(error)!==JSON.stringify({name:'InvalidRequestError',code:'invalid_request',message:'invalid_request'})) throw new Error('Packed error serialization failed');
`,
);
run(['install', '--ignore-scripts'], directory);
const compiler = spawnSync(
  process.execPath,
  [
    resolve(root, 'node_modules/typescript/bin/tsc'),
    '-p',
    join(directory, 'tsconfig.json'),
  ],
  {
    stdio: 'inherit',
  },
);

if (compiler.status !== 0) {
  throw new Error('Packed declaration consumer failed');
}

const smoke = spawnSync(process.execPath, [join(directory, 'smoke.mjs')], {
  cwd: directory,
  stdio: 'inherit',
});

if (smoke.status !== 0) {
  throw new Error('Packed runtime consumer failed');
}

process.stdout.write(`Packed consumer passed in ${directory}\n`);
