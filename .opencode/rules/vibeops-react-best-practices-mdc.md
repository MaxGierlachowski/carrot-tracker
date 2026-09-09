---
description: React best practices for components, hooks, state, performance, accessibility, and testing
globs: "**/*.tsx"
alwaysApply: false
---

# React Best Practices

This rule documents practical, actionable React guidance for components written in TypeScript/TSX. It focuses on patterns teams should follow to improve readability, correctness, performance, and accessibility. Use this rule when authoring or reviewing .tsx files.

## 1. Component Shape: Prefer Small, Focused Functional Components

- Use functional components with clear responsibilities.
- Keep components small and single-purpose. Prefer composition over large prop-saturated components.
- Start component names with a capital letter and use PascalCase.

BAD:

```tsx
// BAD - large component handling unrelated concerns (UI + complex data parsing + formatting)
export function Dashboard(props: any) {
  // fetch logic, parsing, formatting, heavy markup
  return <div>{/* lots of UI */}</div>;
}
```

GOOD:

```tsx
// GOOD - split into focused components
export function Dashboard() {
  return (
    <main>
      <Header />
      <Stats />
      <RecentActivity />
    </main>
  );
}
```

Reference examples: @components/Header.tsx, @components/Stats.tsx

## 2. Hooks: Use React Hooks Correctly

- Use built-in hooks (useState, useEffect, useMemo, useCallback, useRef, useReducer) for component state and lifecycle.
- Only call hooks at the top level of functional components or from custom hooks. Do NOT call hooks conditionally or inside loops.

BAD:

```tsx
// BAD - conditional hook call
export function Example({ enabled }: { enabled: boolean }) {
  if (enabled) {
    const [state, setState] = useState(0); // ❌ violates rules-of-hooks
  }
  return null;
}
```

GOOD:

```tsx
// GOOD - hooks always called in same order
export function Example({ enabled }: { enabled: boolean }) {
  const [state, setState] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    // ...logic when enabled
  }, [enabled]);
  return null;
}
```

- Encapsulate reusable logic in custom hooks (useXxx) and reference them across components (@hooks/useDebouncedValue.ts).

## 3. State Management: Lift State & Avoid Prop Drilling

- Lift state up to the nearest common ancestor when multiple children need it.
- Use React Context for cross-cutting concerns (theme, auth) but keep values minimal (avoid storing rapidly changing values in context).
- For complex local state, prefer useReducer over many useState calls.

GOOD (lift state):

```tsx
function Parent() {
  const [value, setValue] = useState("");
  return <ChildA value={value} onChange={setValue} />;
}
```

GOOD (useReducer for complex state):

```tsx
type State = { items: string[]; loading: boolean };
function reducer(state: State, action: any): State {
  /* ... */
}

function ComplexComponent() {
  const [state, dispatch] = useReducer(reducer, { items: [], loading: false });
  // dispatch actions instead of many useState calls
}
```

Reference: @hooks/useListReducer.ts

## 4. Performance: Prevent Unnecessary Renders (Carefully)

- Optimize only when there's a measurable issue. Premature optimization can add complexity.
- Use useMemo/useCallback for expensive calculations or when passing stable references to memoized children.
- Prefer React.memo for pure child components that re-render unnecessarily.

BAD (unnecessary useMemo everywhere):

```tsx
// BAD - overusing useMemo adds cognitive overhead and can be slower
const value = useMemo(() => compute(x), [x]);
```

GOOD (only when beneficial):

```tsx
// GOOD - memoize expensive derived data
const expensive = useMemo(() => expensiveComputation(data), [data]);

const onClick = useCallback(() => setCount((c) => c + 1), []);
```

- When using React.memo, ensure props equality matters; pass primitives or stable references.
- Prefer keying lists with stable unique IDs (not array index) to avoid reorder bugs.

## 5. Effects & Cleanup

- Always include necessary dependencies in useEffect dependency arrays.
- Avoid stale closures—use refs or include variables in dependencies.
- Clean up subscriptions, timers, or event listeners in the effect return function.

BAD:

```tsx
useEffect(() => {
  window.addEventListener("resize", handleResize);
  // ❌ missing cleanup => memory leak
}, []);
```

GOOD:

```tsx
useEffect(() => {
  window.addEventListener("resize", handleResize);
  return () => window.removeEventListener("resize", handleResize);
}, [handleResize]);
```

- If ESLint's react-hooks/exhaustive-deps suggests adding items, prefer fixing the code to avoid stale values rather than silencing the linter.

## 6. Props, Types, and Default Values

- Use TypeScript types or interfaces for component props and prefer explicitness for public components.
- Destructure props in the function signature for clarity; avoid passing large prop objects around.
- Provide default values with default parameters or defaultProps (for function components prefer default params).

GOOD:

```tsx
type ButtonProps = { label: string; onClick?: () => void };
export function Button({ label, onClick }: ButtonProps) {
  return <button onClick={onClick}>{label}</button>;
}
```

## 7. Lists & Keys

- Always provide a stable key prop when rendering lists. Use a unique id from data.

BAD:

```tsx
{
  items.map((item, idx) => (
    <Item key={idx} item={item} /> // ❌ unstable key if items reorder
  ));
}
```

GOOD:

```tsx
{
  items.map((item) => <Item key={item.id} item={item} />);
}
```

## 8. Accessibility (A11y)

- Use semantic HTML elements (button, nav, main, header, ul/li) whenever possible.
- Ensure interactive elements are keyboard-accessible and have accessible names (aria-label or visible text).
- Use alt text for images and label form controls.

GOOD:

```tsx
<button aria-label="Close modal" onClick={close}>
  ×
</button>
```

Reference: @components/AccessibleButton.tsx

## 9. Forms & Controlled Components

- Prefer controlled components for predictable state handling in forms.
- Avoid unnecessary re-renders by minimizing controlled inputs' scope.

GOOD:

```tsx
function TextInput() {
  const [value, setValue] = useState("");
  return <input value={value} onChange={(e) => setValue(e.target.value)} />;
}
```

## 10. Testing

- Unit test components with react-testing-library focusing on behavior and accessibility, not implementation details.
- Write snapshot tests sparingly and only for stable UIs.
- Test hooks using @testing-library/react-hooks or by wrapping in a test component.

Reference tests: @tests/Button.test.tsx, @tests/useDebouncedValue.test.ts

## 11. Styling

- Prefer CSS Modules, styled components, or utility CSS consistent with the project. Keep styles co-located when it improves maintainability.
- Avoid global CSS collisions by scoping styles using modules or BEM conventions.

## 12. When to Use Client-Side Only Code

- Avoid using browser-only APIs (window, document) during server-side rendering. Guard usage in effects or check typeof window !== 'undefined'.

GOOD:

```tsx
useEffect(() => {
  // safe to use window here
  const width = window.innerWidth;
}, []);
```

## 13. Code Examples: Common Mistakes and Fixes

1. Stale closure fixing

BAD:

```tsx
function Timer() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setCount(count + 1), 1000); // uses stale `count`
    return () => clearInterval(id);
  }, []);
}
```

GOOD:

```tsx
function Timer() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setCount((c) => c + 1), 1000); // functional update avoids stale closure
    return () => clearInterval(id);
  }, []);
}
```

2. Avoid unnecessary prop creation each render

BAD:

```tsx
function Parent({ x }: { x: number }) {
  const handle = () => doSomething(x); // new function every render
  return <Child onDo={handle} />;
}
```

GOOD:

```tsx
function Parent({ x }: { x: number }) {
  const handle = useCallback(() => doSomething(x), [x]);
  return <Child onDo={handle} />;
}
```

## 14. When to Escalate: Use Libraries or Different Patterns

- Use form libraries (react-hook-form, Formik) for large complex forms.
- Use state management (Redux, Zustand, recoil) when local state patterns become unwieldy—choose based on team familiarity and app requirements.

## 15. References (Canonical Files)

- @components/Button.tsx
- @components/AccessibleButton.tsx
- @hooks/useDebouncedValue.ts
- @tests/Button.test.tsx

## Summary

- Favor small, focused functional components and custom hooks for reuse.
- Use hooks correctly (top-level only) and include proper dependencies.
- Optimize only when necessary; prefer readable code first.
- Prioritize accessibility and testing.

Apply this rule to .tsx files during reviews and when creating new components. If a code example is unfamiliar, consult the referenced canonical files listed above.
