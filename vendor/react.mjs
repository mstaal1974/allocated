// ESM bridge to the vendored React UMD global (loaded via a classic <script> in
// index.html as window.React). Lets app code `import ... from 'react'` with no
// build step and no CDN.
const React = window.React;
export default React;
export const {
  createElement,
  Fragment,
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  useSyncExternalStore,
} = React;
