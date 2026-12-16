# Third-party notices

## Silly Teyvat dialogue page splitting

The `splitFormattedPages` helper in `src/renderer.js` adapts the DOM-range paging approach used by Silly Teyvat's `dialogue-pages.js`:

- Source: https://github.com/noetypes/silly-teyvat-dist/blob/main/dialogue-pages.js
- Copyright: Copyright (c) 2026 Fan VN project contributors
- License: MIT

The implementation has been adapted for Chronicle's renderer and kept read-only: it clones formatted DOM fragments into temporary pages and does not split, rename, append, or save SillyTavern chat messages.

MIT License notice from the source project:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
