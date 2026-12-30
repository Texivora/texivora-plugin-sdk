import { expect, it } from 'vite-plus/test';
import { partStyle } from '../src/css.js';

function kept(css: string) {
  const style = partStyle(css);

  return style?.css.replaceAll(style.className, 'part');
}

it('keeps CSS to its part', () => {
  expect(
    kept(`
      color: red;
      &:hover:not(:nth-child(2)) { transform: translateY(-2px); }
      :hover > & { color: blue; }
      @container (width < 300px) { &::before { content: "}"; } }
    `),
  ).toBe(
    '.part{color:red;}' +
      '.part:hover:not(:nth-child(2)){transform:translateY(-2px);}' +
      ':hover>.part{color:blue;}' +
      '@container (width < 300px){.part::before{content:"}";}}',
  );
});

it('gives keyframes a name of their own', () => {
  expect(
    kept(`
      animation: fade 1s ease, fade-out 1s;
      @keyframes fade { from { opacity: 0; } 50.5% { opacity: 1; } }
    `),
  ).toBe(
    '.part{animation:part-fade 1s ease,fade-out 1s;}' +
      '@keyframes part-fade{from{opacity:0;}50.5%{opacity:1;}}',
  );
});

it('renames keyframes inside a condition too', () => {
  expect(
    kept('@media print { animation: a 1s; @keyframes a { to { order: 1; } } }'),
  ).toBe(
    '@media print{.part{animation:part-a 1s;}@keyframes part-a{to{order:1;}}}',
  );
});

it.each([
  '} body { display: none',
  'color: red; } @media all { * { color: red; }',
  'color: red; } { color: blue',
  'span { color: red; }',
  '& span { color: red; }',
  '& + & { color: red; } & ~ div { color: red; }',
  '&, body { color: red; }',
  'body:has(&) { color: red; }',
  'body:not(a > &:hover) { color: red; }',
  '[title=" &"] { color: red; }',
  '@import "x.css";',
  '@layer base { color: red; }',
  '@font-face { font-family: a; }',
  '@keyframes a { from { background: url(x.png); } }',
  'background: url(https://example.com/x.png);',
  'background: IMAGE-SET("x.png" 1x);',
  String.raw`background: u\72l(x.png);`,
  'content: "abc',
  'width: calc(1px',
  '--x: { a: b };',
  'content: "</style>";',
  '&:is(</style><img src=x onerror=alert(1)>) { color: red; }',
  '&:is(</sty/*x*/le>) { color: red; }',
  'view-transition-name: root;',
  'anchor-name: --menu;',
  'container: page / inline-size;',
  'container: page;',
  'background: element(#account);',
  'background: -moz-element(#account);',
])('refuses CSS that could reach further: %s', (css) => {
  expect(kept(css)).toBeUndefined();
});
