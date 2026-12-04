/**
 * Renders a Next.js SERVER page in Jest. This file has no tests of its own.
 *
 * Pages such as /landing and /dashboard are async server components: a <Suspense> that holds an
 * `async function Something()`. React Testing Library cannot render those, so this helper walks the
 * element tree the page returns, awaits every async component it finds (what the server does) and then
 * renders the plain result. It does not know any component name, so renaming components in the source
 * does not break the tests that use it.
 *
 * The page's own imports must be mocked by the test file (next/server, next/navigation, the Supabase
 * server client and, if wanted, the data functions) - see Dashboards.frontend.test.tsx.
 */
import { cloneElement, isValidElement, type ReactElement, type ReactNode, Children } from 'react';
import { render } from '@testing-library/react';

const isAsync = (type: unknown): type is (props: unknown) => Promise<ReactNode> =>
  typeof type === 'function' && (type as { constructor: { name: string } }).constructor.name === 'AsyncFunction';

async function resolveNode(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolveNode));
  if (!isValidElement(node)) return node;

  const element = node as ReactElement<Record<string, unknown>>;
  if (isAsync(element.type)) return resolveNode(await element.type(element.props));

  // Resolve every prop that holds an element (children, or props such as yourOrgs={<Suspense>...}).
  const props: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(element.props ?? {})) {
    props[key] = isValidElement(value) || Array.isArray(value) ? await resolveNode(value as ReactNode) : value;
  }
  return cloneElement(element, props);
}

/** Awaits every async component in `node` and returns the finished tree. */
export const resolveServerTree = resolveNode;

/** Calls the page function (the default export of page.tsx), resolves its async parts and renders it. */
export async function renderServerPage(page: (props?: never) => ReactNode | Promise<ReactNode>) {
  const tree = await resolveNode(await page());
  return render(<>{Children.toArray(tree)}</>);
}
