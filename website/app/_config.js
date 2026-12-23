import { defineRoute } from '@opentf/afw';

// Every page is prerendered once, at build time, and hydrated in the browser.
export default defineRoute({ render: 'static' });
