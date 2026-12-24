// @vitest-environment happy-dom

import { cleanup, render } from '@testing-library/react';
import { describePlugin, type PluginDescription } from '@texivora/plugin-sdk';
import { afterEach, expect, it } from 'vite-plus/test';
import { createPluginRenderer } from '../src/index.js';

afterEach(cleanup);

interface HostPlugin extends PluginDescription {
  drawings: Record<string, string>;
}

const { PluginPage, PluginPreview, PluginSources } =
  createPluginRenderer<HostPlugin>({
    text: ({ section }) => <p>{section.text}</p>,
    gallery: ({ section, plugin, preview }) => (
      <ul data-preview={preview}>
        {section.items.map(({ icon, label }) => (
          <li key={icon}>
            {label}: {plugin.drawings[icon]}
          </li>
        ))}
      </ul>
    ),
    facts: ({ section }) => (
      <dl>
        {section.items.map(({ label, value }) => (
          <div key={label}>
            {label}: {value}
          </div>
        ))}
      </dl>
    ),
    source: ({ source }) => <a href={source.url}>{source.label}</a>,
  });

const plugin: HostPlugin = {
  ...describePlugin({
    type: 'assets',
    name: 'Shapes',
    about: {
      description: 'Shapes.',
      sources: {
        website: { label: 'Website', url: 'https://example.com' },
        code: { label: 'GitHub', url: 'https://example.com/code' },
      },
      sections: [
        { type: 'text', text: 'Draw with them.' },
        { type: 'gallery', items: [{ icon: 'circle' }] },
      ],
    },
    icons: {
      file: './icons.json',
      license: { name: 'MIT', url: 'https://example.com/license' },
    },
  }),
  drawings: { circle: 'O' },
};

it('draws every section of a page in order, with the host’s components', () => {
  const { container } = render(<PluginPage plugin={plugin} />);

  expect(container.innerHTML).toBe(
    '<p>Draw with them.</p><ul data-preview="false"><li>circle: O</li></ul><dl><div>License: MIT</div></dl>',
  );
});

it('draws only the preview where there is little room', () => {
  const { container } = render(<PluginPreview plugin={plugin} />);

  expect(container.innerHTML).toBe(
    '<ul data-preview="true"><li>circle: O</li></ul>',
  );
});

it('links to every source in order', () => {
  const { container } = render(<PluginSources plugin={plugin} />);

  expect(container.innerHTML).toBe(
    '<a href="https://example.com">Website</a><a href="https://example.com/code">GitHub</a>',
  );
});

it('leaves out sections it does not know', () => {
  const later = { type: 'constructor' } as never;
  const { container } = render(
    <PluginPage
      plugin={{ ...plugin, sections: [later, ...plugin.sections.slice(0, 1)] }}
    />,
  );

  expect(container.innerHTML).toBe('<p>Draw with them.</p>');
});
