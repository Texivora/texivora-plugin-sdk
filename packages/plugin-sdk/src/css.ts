import hash from '@emotion/hash';
import {
  COMMENT,
  compile,
  DECLARATION,
  type Element,
  KEYFRAMES,
  RULESET,
  serialize,
  stringify,
} from 'stylis';

/** The CSS of one part, for a browser. */
export interface PartStyle {
  /** What the part gets. The same CSS always has the same one. */
  className: string;
  css: string;
}

const conditions = new Set([
  '@container',
  '@media',
  '@starting-style',
  '@supports',
]);
const argument = String.raw`\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)`;
const attribute = String.raw`\[(?:aria|data)-[a-z-]+(?:=(?:[\w-]+|"[\w -]*"))?\]`;
const states = String.raw`(?:::?[a-z-]+(?:${argument})?|${attribute})*`;
const loadsFiles = /(?:url|src|image|image-set|cross-fade)\s*\(/i;
/** What shows, or gives a name to, something that is not only of the part. */
const reachesPage =
  /^(?:anchor-(?:name|scope)|container(?:-name)?|timeline-scope|(?:scroll|view)-timeline(?:-name)?|view-transition-[a-z]+)\s*:|[\s:,(](?:-moz-)?element\s*\(/i;
const quoted = /"[^"\n]*"|'[^'\n]*'/g;

/** One text of several, where a later one wins, as in one rule. */
export function joinCss(texts: readonly (string | undefined)[]) {
  return texts.filter(Boolean).join(';\n');
}

/** Whether this text ends where it seems to, so nothing after it changes. */
function isClosed(text: string) {
  const rest = text.replace(quoted, '');
  let depth = 0;

  for (const character of rest) {
    if (character === '(') {
      depth += 1;
    } else if (character === ')') {
      depth -= 1;
    }

    if (depth < 0) {
      return false;
    }
  }

  return depth === 0 && !/["'{}\\]|<\/|\/\*/.test(rest) && !/<\//.test(text);
}

function childrenOf({ children }: Element) {
  return Array.isArray(children) ? children : [];
}

function isAllowedDeclaration({ type, value }: Element) {
  return (
    type === COMMENT ||
    (type === DECLARATION &&
      isClosed(value) &&
      !loadsFiles.test(value) &&
      !reachesPage.test(value))
  );
}

/**
 * Whether it is only about the part. A selector can say what is around the
 * part, such as `:hover > &`, but it has to end with the part itself.
 */
function isAllowed(element: Element, ofPart: RegExp): boolean {
  const { type, value, props } = element;

  if (type === RULESET) {
    const selectors = [props].flat();

    return (
      selectors.length > 0 &&
      selectors.every((selector) => ofPart.test(selector)) &&
      childrenOf(element).every(isAllowedDeclaration)
    );
  }

  if (type === KEYFRAMES) {
    return (
      /^@keyframes [a-z][\w-]*$/i.test(value) &&
      childrenOf(element).every(
        (step) =>
          /^(?:from|to|[\d.%,\s])+$/.test(step.value) &&
          childrenOf(step).every(isAllowedDeclaration),
      )
    );
  }

  return (
    type === COMMENT ||
    (conditions.has(type) &&
      isClosed(value) &&
      childrenOf(element).every((child) => isAllowed(child, ofPart)))
  );
}

/** Also those inside a condition, such as `@media`. */
function keyframesIn(elements: Element[]): Element[] {
  return elements.flatMap((element) =>
    element.type === KEYFRAMES ? [element] : keyframesIn(childrenOf(element)),
  );
}

/** Gives keyframes a name of their own, as the names are for the whole page. */
function renameKeyframes(elements: Element[], className: string) {
  const names = keyframesIn(elements).map(({ props }) =>
    String([props].flat()[0]),
  );

  if (names.length === 0) {
    return;
  }

  const named = new RegExp(
    String.raw`(?<![\w-])(?:${names.join('|')})(?![\w-])`,
    'g',
  );

  function rename(text: string) {
    return text.replace(named, (name) => `${className}-${name}`);
  }

  function visit(element: Element) {
    if (element.type === KEYFRAMES) {
      element.value = rename(element.value);
    } else if (
      element.type === DECLARATION &&
      /^animation(?:-name)?$/.test(String(element.props))
    ) {
      element.value = `${String(element.props)}:${rename(String(element.children))};`;
    } else {
      childrenOf(element).forEach(visit);
    }
  }

  elements.forEach(visit);
}

/**
 * Keeps CSS to one part of a component, or gives nothing for CSS that could
 * reach further: other elements, files, or names that the whole page shares.
 */
function readPartStyle(css: string): PartStyle | undefined {
  const className = `part-${hash(css)}`;
  const ofPart = new RegExp(
    String.raw`^(?:.*[\s>+~])?\.${className}${states}$`,
    's',
  );
  const elements = compile(`.${className}{${css}}`);

  if (!elements.every((element) => isAllowed(element, ofPart))) {
    return undefined;
  }

  renameKeyframes(elements, className);

  const text = serialize(elements, stringify);

  // It would end the `style` element that a host puts it in. Comments are gone
  // by now, so one can't hide it.
  return text.includes('</') ? undefined : { className, css: text };
}

const read = new Map<string, PartStyle | undefined>();

/**
 * The same as before for CSS that was read already, as a component is drawn
 * again and again.
 */
export function partStyle(css: string) {
  if (!read.has(css)) {
    // Only code that makes new CSS all the time gets here.
    if (read.size >= 1000) {
      read.clear();
    }

    read.set(css, readPartStyle(css));
  }

  return read.get(css);
}
