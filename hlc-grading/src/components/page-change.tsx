import { Suspense, startTransition, useEffect, useState, ViewTransition } from "react";
import { useRouter, useRouterState, type AnyRouter } from "@tanstack/react-router";

/**
 * The router publishes the next match outside a React transition.
 * Hold the current page, then swap it inside startTransition so the fade can run.
 * Sibling tabs fade. They do not slide.
 */
export function FadingOutlet() {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [shown, setShown] = useState(pathname);

  useEffect(() => {
    if (pathname !== shown) startTransition(() => setShown(pathname));
  }, [pathname, shown]);

  const Comp = componentAt(router, shown);

  return (
    <ViewTransition key={shown} enter="fade-in" exit="fade-out" default="none">
      <div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          {Comp ? <Comp /> : null}
        </Suspense>
      </div>
    </ViewTransition>
  );
}

function componentAt(router: AnyRouter, pathname: string) {
  for (const route of Object.values(router.routesById)) {
    if (route.fullPath === pathname) return route.options.component ?? null;
  }
  return null;
}
