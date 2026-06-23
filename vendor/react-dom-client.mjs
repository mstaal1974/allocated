// ESM bridge to the vendored ReactDOM UMD global (window.ReactDOM), exposing the
// React 18 client API used by the app.
const ReactDOM = window.ReactDOM;
export const createRoot = ReactDOM.createRoot;
export default ReactDOM;
