# Build Notes

From a given entry point HTML file, it will go through three phases:
1. **Initializing** the file tree data structure
2. **Building** the file which edits it in whatever way we need
3. **Rendering** the file to a new file in the given output directory.

## Initializing
### `html`
* We ignore anchor tags with the `external` attribute because those link to files that we don't have control over and thus do not need to build.

## Building
### `html`
* For HTML files we have to update relative imports
